import React, { useCallback, useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  PackageX,
  CalendarRange,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Truck,
  Copy,
  Check,
  Search,
  ChevronRight,
  TrendingDown,
  DollarSign,
  Filter,
  Flame,
  ArrowRight
} from 'lucide-react';

import { useCurrency } from '../context/CurrencyContext';
import { descargarYGuardarArchivo } from '../utils/fileDownloader';

export type ArticuloEnCero = {
  articuloId: number;
  codigoArticulo: string;
  nombreArticulo: string;
  descripcion?: string;
  stockInicial: number;
  cantidadCompradaPeriodo: number;
  cantidadVendidaPeriodo: number;
  existenciaActual: number;
  estadoStock: 'AGOTADO' | 'BAJO_STOCK';
  stockMinimo: number;
  stockOptimo: number;
  sugeridoReponer: number;
  totalVendidoPeriodo: number;
  ultimaVentaFecha: string | null;
  diasAgotado: number | null;
  prioridad: 'ALTA' | 'MEDIA' | 'BAJA';
  cantidadVendidaTotal: number;
  costoCompra: number;
  costoCompraUSD: number;
  costoCompraCOP: number;
  precioVenta: number;
  precioVentaUSD: number;
  precioVentaCOP: number;
  ultimoProveedor: string;
  ultimaCompraFecha: string | null;
  ultimoCostoCompra: number | null;
  subtotalEstimadoUSD: number;
  subtotalEstimadoCOP: number;
};

type RespuestaReporte = {
  desde: string;
  hasta: string;
  criterio: string;
  filtroStock: string;
  umbralBajoStock: number;
  generadoEn: string;
  totalArticulos: number;
  totalAgotados: number;
  totalBajoStock: number;
  totalUnidadesVendidasPeriodo: number;
  totalInversionSugeridaUSD: number;
  totalInversionSugeridaCOP: number;
  totalProveedores: number;
  proveedoresDisponibles: string[];
  articulos: ArticuloEnCero[];
};

function hoyISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function primerDiaMesISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

const fmtFechaHora = (v: string | null) => {
  if (!v) return 'Sin ventas registradas';
  try {
    const d = new Date(v);
    return d.toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return String(v);
  }
};

export const ReporteArticulosEnCeroPage = () => {
  const { monedaDefecto } = useCurrency();

  const [desde, setDesde] = useState(primerDiaMesISO());
  const [hasta, setHasta] = useState(hoyISO());
  const [criterio, setCriterio] = useState<'AGOTADOS_EN_RANGO' | 'ULTIMA_VENTA_EN_RANGO' | 'TODOS_EN_CERO'>('AGOTADOS_EN_RANGO');
  const [filtroStock, setFiltroStock] = useState<'CERO_Y_BAJO_STOCK' | 'SOLO_CERO' | 'SOLO_BAJO_STOCK'>('CERO_Y_BAJO_STOCK');
  const [umbralBajoStock, setUmbralBajoStock] = useState<number>(3);
  const [busqueda, setBusqueda] = useState('');
  const [filtroProveedor, setFiltroProveedor] = useState('TODOS');
  const [filtroPrioridad, setFiltroPrioridad] = useState<'TODAS' | 'ALTA' | 'MEDIA' | 'BAJA'>('TODAS');

  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RespuestaReporte | null>(null);
  const [descargando, setDescargando] = useState<'excel' | 'pdf' | null>(null);
  const [notificacion, setNotificacion] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);
  const [copiado, setCopiado] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await api.get<RespuestaReporte>('/reportes/articulos-en-cero', {
        params: { desde, hasta, criterio, filtroStock, umbralBajoStock },
      });
      setData(res.data);
    } catch (e: any) {
      const baseMsg = e?.response?.data?.mensaje || e?.message || 'Error al consultar artículos en reposición.';
      const detalle = e?.response?.data?.detalle ? ` (${e.response.data.detalle})` : '';
      setError(`${baseMsg}${detalle}`);
      setData(null);
    } finally {
      setCargando(false);
    }
  }, [desde, hasta, criterio, filtroStock, umbralBajoStock]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Accesos rápidos de fecha
  const setRangoHoy = () => {
    const h = hoyISO();
    setDesde(h);
    setHasta(h);
  };

  const setRangoUltimos7Dias = () => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setDesde(`${y}-${m}-${day}`);
    setHasta(hoyISO());
  };

  const setRangoMesActual = () => {
    setDesde(primerDiaMesISO());
    setHasta(hoyISO());
  };

  const setRangoMesAnterior = () => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const inicio = `${y}-${m}-01`;
    const ultimoDia = new Date(y, d.getMonth() + 1, 0).getDate();
    const fin = `${y}-${m}-${String(ultimoDia).padStart(2, '0')}`;
    setDesde(inicio);
    setHasta(fin);
  };

  // Artículos filtrados por búsqueda, proveedor y prioridad
  const articulosFiltrados = useMemo(() => {
    if (!data?.articulos) return [];
    return data.articulos.filter((a) => {
      // Filtro texto
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase().trim();
        const coincide =
          a.nombreArticulo.toLowerCase().includes(q) ||
          a.codigoArticulo.toLowerCase().includes(q) ||
          (a.ultimoProveedor && a.ultimoProveedor.toLowerCase().includes(q));
        if (!coincide) return false;
      }
      // Filtro proveedor
      if (filtroProveedor !== 'TODOS' && a.ultimoProveedor !== filtroProveedor) {
        return false;
      }
      // Filtro prioridad
      if (filtroPrioridad !== 'TODAS' && a.prioridad !== filtroPrioridad) {
        return false;
      }
      return true;
    });
  }, [data?.articulos, busqueda, filtroProveedor, filtroPrioridad]);

  // Totales calculados en base a lo filtrado
  const resumenFiltrado = useMemo(() => {
    let vendidas = 0;
    let inversionUSD = 0;
    let inversionCOP = 0;
    let agotados = 0;
    let bajoStock = 0;
    articulosFiltrados.forEach((a) => {
      vendidas += a.cantidadVendidaPeriodo;
      inversionUSD += a.subtotalEstimadoUSD;
      inversionCOP += a.subtotalEstimadoCOP;
      if (a.existenciaActual <= 0) {
        agotados++;
      } else {
        bajoStock++;
      }
    });
    return {
      totalArticulos: articulosFiltrados.length,
      agotados,
      bajoStock,
      vendidas,
      inversionUSD: Number(inversionUSD.toFixed(2)),
      inversionCOP: Math.round(inversionCOP),
    };
  }, [articulosFiltrados]);

  // Copiar lista de reposición optimizada (si hay proveedor seleccionado, se adapta para él)
  const copiarListaReposicion = () => {
    if (!articulosFiltrados.length) return;
    const provTxt = filtroProveedor !== 'TODOS' ? ` - PROVEEDOR: ${filtroProveedor}` : '';
    const lines = [
      `ORDEN SUGERIDA DE REPOSICIÓN (${desde} al ${hasta})${provTxt}`,
      '=========================================================================================',
      'CÓDIGO         | PEDIR (ÓPTIMO) | QUEDAN       | ARTÍCULO                              | PROVEEDOR',
      '-----------------------------------------------------------------------------------------',
      ...articulosFiltrados.map((a) => {
        const cod = a.codigoArticulo.padEnd(14, ' ');
        const cant = `+${a.sugeridoReponer} uds.`.padEnd(14, ' ');
        const qued = (a.existenciaActual <= 0 ? '0 (Agotado)' : `${a.existenciaActual} (Bajo)`).padEnd(12, ' ');
        const nom = (a.nombreArticulo.length > 36 ? a.nombreArticulo.slice(0, 34) + '..' : a.nombreArticulo).padEnd(38, ' ');
        return `${cod} | ${cant} | ${qued} | ${nom} | ${a.ultimoProveedor}`;
      }),
      '=========================================================================================',
      `Total a reponer: ${articulosFiltrados.length} (Agotados: ${resumenFiltrado.agotados}, Bajo Stock: ${resumenFiltrado.bajoStock}) | Inversión estimada: ${
        monedaDefecto === 'COP'
          ? `$${resumenFiltrado.inversionCOP.toLocaleString('es-CO')} COP`
          : `$${resumenFiltrado.inversionUSD.toFixed(2)} USD`
      }`,
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 3000);
  };

  // Exportar Excel con desglose completo del movimiento
  const exportarExcel = async () => {
    if (!articulosFiltrados.length) return;
    setDescargando('excel');
    try {
      const rows = articulosFiltrados.map((a, idx) => ({
        'N°': idx + 1,
        'Código': a.codigoArticulo,
        'Artículo': a.nombreArticulo,
        'Estado': a.existenciaActual <= 0 ? 'AGOTADO' : 'BAJO STOCK',
        'Habían (Stock Inicial)': a.stockInicial,
        'Se Movieron (Ventas)': a.cantidadVendidaPeriodo,
        'Quedan (Stock Actual)': a.existenciaActual,
        'Stock Mínimo': a.stockMinimo,
        'Stock Óptimo': a.stockOptimo,
        'Sugerido a Reponer': a.sugeridoReponer,
        'Prioridad': a.prioridad,
        'Días Agotado': a.diasAgotado !== null ? a.diasAgotado : 'N/A',
        'Última Venta': a.ultimaVentaFecha ? fmtFechaHora(a.ultimaVentaFecha) : 'Sin ventas',
        'Costo USD': a.costoCompraUSD,
        'Costo COP': a.costoCompraCOP,
        'Subtotal Estimado USD': a.subtotalEstimadoUSD,
        'Subtotal Estimado COP': a.subtotalEstimadoCOP,
        'Último Proveedor': a.ultimoProveedor,
        'Fecha Última Compra': a.ultimaCompraFecha || 'N/A',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'ReposicionInventario');
      const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });

      const fileName = `reposicion_inventario_${desde}_al_${hasta}.xlsx`;
      await descargarYGuardarArchivo(fileName, base64, true);

      setNotificacion({
        tipo: 'success',
        texto: `Reporte Excel guardado en Descargas: ${fileName}`,
      });
      setTimeout(() => setNotificacion(null), 5000);
    } catch (err: any) {
      console.error('Error al exportar Excel:', err);
      setNotificacion({
        tipo: 'error',
        texto: 'No se pudo generar el archivo Excel.',
      });
      setTimeout(() => setNotificacion(null), 5000);
    } finally {
      setDescargando(null);
    }
  };

  // Exportar PDF con formato apaisado ejecutivo
  const exportarPDF = async () => {
    if (!articulosFiltrados.length) return;
    setDescargando('pdf');
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });

      // Encabezado
      doc.setFontSize(15);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE DE MOVIMIENTO Y REPOSICIÓN DE INVENTARIO', 14, 15);

      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Período analizado: ${desde} al ${hasta}   |   Filtro: ${
          filtroStock === 'SOLO_CERO'
            ? 'Solo Agotados (0)'
            : filtroStock === 'SOLO_BAJO_STOCK'
            ? `Solo Poca Existencia (<= ${umbralBajoStock})`
            : `Agotados y Bajo Stock (<= ${umbralBajoStock})`
        }   |   Generado: ${new Date().toLocaleString('es-CO')}`,
        14,
        21
      );

      // Resumen estadístico
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.text(
        `Total a Reponer: ${resumenFiltrado.totalArticulos} (Agotados: ${resumenFiltrado.agotados}, Bajo Stock: ${resumenFiltrado.bajoStock})  |  Ventas Período: ${resumenFiltrado.vendidas} uds.  |  Inversión Estimada: $${resumenFiltrado.inversionUSD} USD ($${resumenFiltrado.inversionCOP.toLocaleString('es-CO')} COP)`,
        14,
        28
      );

      // Tabla
      autoTable(doc, {
        startY: 32,
        head: [
          [
            '#',
            'Código',
            'Artículo',
            'Estado',
            'Habían',
            'Movidos',
            'Quedan',
            'Óptimo',
            'A Reponer',
            'Días 0',
            'Prioridad',
            'Costo COP',
            'Subtotal COP',
            'Proveedor',
          ],
        ],
        body: articulosFiltrados.map((a, i) => [
          i + 1,
          a.codigoArticulo,
          a.nombreArticulo.length > 25 ? a.nombreArticulo.slice(0, 23) + '...' : a.nombreArticulo,
          a.existenciaActual <= 0 ? 'Agotado' : 'Bajo Stock',
          a.stockInicial,
          a.cantidadVendidaPeriodo,
          a.existenciaActual,
          a.stockOptimo,
          `+${a.sugeridoReponer}`,
          a.diasAgotado !== null ? `${a.diasAgotado}d` : '-',
          a.prioridad,
          `$${Math.round(a.costoCompraCOP).toLocaleString('es-CO')}`,
          `$${Math.round(a.subtotalEstimadoCOP).toLocaleString('es-CO')}`,
          a.ultimoProveedor.length > 18 ? a.ultimoProveedor.slice(0, 16) + '...' : a.ultimoProveedor,
        ]),
        headStyles: {
          fillColor: [79, 70, 229],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.5,
        },
        styles: {
          fontSize: 7,
          cellPadding: 1.8,
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
      });

      const base64 = doc.output('datauristring').split(',')[1];
      const fileName = `reposicion_inventario_${desde}_al_${hasta}.pdf`;
      await descargarYGuardarArchivo(fileName, base64, true);

      setNotificacion({
        tipo: 'success',
        texto: `Reporte PDF guardado en Descargas: ${fileName}`,
      });
      setTimeout(() => setNotificacion(null), 5000);
    } catch (err: any) {
      console.error('Error al exportar PDF:', err);
      setNotificacion({
        tipo: 'error',
        texto: 'No se pudo generar el archivo PDF.',
      });
      setTimeout(() => setNotificacion(null), 5000);
    } finally {
      setDescargando(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER BREADCRUMB */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Link to="/dashboard" className="hover:text-indigo-600">
              Inicio
            </Link>
            <ChevronRight size={12} />
            <span className="text-slate-700">Reportes</span>
            <ChevronRight size={12} />
            <span className="text-indigo-600 font-bold">Reposición de Inventario</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <PackageX size={26} className="text-rose-600" />
            Movimiento y Reposición de Inventario
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Artículos agotados (en cero) y con baja existencia. Flujo: <strong className="text-slate-700">Habían</strong> &rarr; <strong className="text-slate-700">Se Movieron</strong> &rarr; <strong className="text-slate-700">Quedan</strong> &rarr; <strong className="text-slate-700">Stock Óptimo / Sugerido a Reponer</strong>
          </p>
        </div>

        {/* ACCIONES DE EXPORTACIÓN Y COPIADO */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copiarListaReposicion}
            disabled={cargando || !articulosFiltrados.length}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all disabled:opacity-50 flex items-center gap-1.5"
            title="Copiar lista para orden de compra o mensaje al proveedor"
          >
            {copiado ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            {copiado ? '¡Copiado!' : 'Copiar Pedido'}
          </button>

          <button
            type="button"
            onClick={exportarExcel}
            disabled={cargando || !articulosFiltrados.length || descargando !== null}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 flex items-center gap-1.5 shadow-sm shadow-emerald-600/20"
          >
            <FileSpreadsheet size={15} />
            {descargando === 'excel' ? 'Generando...' : 'Exportar Excel'}
          </button>

          <button
            type="button"
            onClick={exportarPDF}
            disabled={cargando || !articulosFiltrados.length || descargando !== null}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 flex items-center gap-1.5 shadow-sm shadow-indigo-600/20"
          >
            <FileText size={15} />
            {descargando === 'pdf' ? 'Generando...' : 'Exportar PDF'}
          </button>
        </div>
      </div>

      {/* NOTIFICACIÓN */}
      {notificacion && (
        <div
          className={`p-4 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            notificacion.tipo === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {notificacion.tipo === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{notificacion.texto}</span>
        </div>
      )}

      {/* CONTROLES DE FECHA Y FILTROS AVANZADOS */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
              <CalendarRange size={16} className="text-slate-400" />
              <span className="text-xs font-bold text-slate-500 uppercase">Desde:</span>
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg text-xs font-bold px-2 py-1 text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
              <span className="text-xs font-bold text-slate-500 uppercase">Hasta:</span>
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg text-xs font-bold px-2 py-1 text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {/* Filtro Existencia */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
              <span className="text-xs font-bold text-slate-500 uppercase">Existencia:</span>
              <select
                value={filtroStock}
                onChange={(e) => setFiltroStock(e.target.value as any)}
                className="bg-white border border-slate-300 rounded-lg text-xs font-bold px-2 py-1 text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="CERO_Y_BAJO_STOCK">En Cero y Bajo Stock (Todos a reponer)</option>
                <option value="SOLO_CERO">Solo en Cero (Agotados)</option>
                <option value="SOLO_BAJO_STOCK">Solo Poca Existencia (&gt; 0)</option>
              </select>
            </div>

            {/* Umbral Bajo Stock (si no es solo cero) */}
            {filtroStock !== 'SOLO_CERO' && (
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
                <span className="text-xs font-bold text-slate-500 uppercase">Poco stock si &le;:</span>
                <select
                  value={umbralBajoStock}
                  onChange={(e) => setUmbralBajoStock(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded-lg text-xs font-bold px-2 py-1 text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value={1}>&le; 1 unidad</option>
                  <option value={2}>&le; 2 unidades</option>
                  <option value={3}>&le; 3 unidades (Predeterminado)</option>
                  <option value={5}>&le; 5 unidades</option>
                  <option value={8}>&le; 8 unidades</option>
                  <option value={10}>&le; 10 unidades</option>
                  <option value={15}>&le; 15 unidades</option>
                </select>
              </div>
            )}

            {/* Criterio */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
              <span className="text-xs font-bold text-slate-500 uppercase">Criterio:</span>
              <select
                value={criterio}
                onChange={(e) => setCriterio(e.target.value as any)}
                className="bg-white border border-slate-300 rounded-lg text-xs font-bold px-2 py-1 text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="AGOTADOS_EN_RANGO">Movidos o agotados en el período</option>
                <option value="ULTIMA_VENTA_EN_RANGO">Última venta registrada en el rango</option>
                <option value="TODOS_EN_CERO">Catálogo completo con existencia actual baja/cero</option>
              </select>
            </div>

            <button
              type="button"
              onClick={cargar}
              disabled={cargando}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 flex items-center gap-2 shadow-xs"
            >
              <RefreshCw size={14} className={cargando ? 'animate-spin' : ''} />
              Actualizar
            </button>
          </div>

          {/* Accesos rápidos de rango */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase mr-1">Rápido:</span>
            <button
              type="button"
              onClick={setRangoHoy}
              className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 transition"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={setRangoUltimos7Dias}
              className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 transition"
            >
              7 Días
            </button>
            <button
              type="button"
              onClick={setRangoMesActual}
              className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 transition"
            >
              Este Mes
            </button>
            <button
              type="button"
              onClick={setRangoMesAnterior}
              className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 transition"
            >
              Mes Anterior
            </button>
          </div>
        </div>

        {/* FILTROS ADICIONALES: PROVEEDOR Y PRIORIDAD */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-slate-400" />
            <span className="text-xs font-bold text-slate-600">Proveedor:</span>
            <select
              value={filtroProveedor}
              onChange={(e) => setFiltroProveedor(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold px-2.5 py-1 text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 max-w-xs"
            >
              <option value="TODOS">Todos los proveedores ({data?.totalProveedores || 0})</option>
              {data?.proveedoresDisponibles?.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600">Prioridad:</span>
            <select
              value={filtroPrioridad}
              onChange={(e) => setFiltroPrioridad(e.target.value as any)}
              className="bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold px-2.5 py-1 text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="TODAS">Todas las prioridades</option>
              <option value="ALTA">🔴 Alta prioridad (Alta rotación)</option>
              <option value="MEDIA">🟡 Media prioridad</option>
              <option value="BAJA">⚪ Baja prioridad</option>
            </select>
          </div>

          {(filtroProveedor !== 'TODOS' || filtroPrioridad !== 'TODAS' || busqueda) && (
            <button
              type="button"
              onClick={() => {
                setFiltroProveedor('TODOS');
                setFiltroPrioridad('TODAS');
                setBusqueda('');
              }}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700 underline transition"
            >
              Restablecer filtros
            </button>
          )}
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="p-4 rounded-xl text-xs font-bold flex items-center gap-2 bg-rose-50 text-rose-800 border border-rose-200">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* KPI STAT CARDS */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
              <PackageX size={22} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total a Reponer</p>
              <p className="text-2xl font-black text-slate-800">{resumenFiltrado.totalArticulos}</p>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] font-bold">
                <span className="text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md">
                  {resumenFiltrado.agotados} en cero
                </span>
                <span className="text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md">
                  {resumenFiltrado.bajoStock} bajo stock
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <TrendingDown size={22} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Se Movieron (Ventas)</p>
              <p className="text-2xl font-black text-slate-800">
                {resumenFiltrado.vendidas} <span className="text-xs font-bold text-slate-400">uds.</span>
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
              <DollarSign size={22} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Inversión Estimada</p>
              <p className="text-xl font-black text-emerald-700">
                {monedaDefecto === 'COP'
                  ? `$${resumenFiltrado.inversionCOP.toLocaleString('es-CO')} COP`
                  : `$${resumenFiltrado.inversionUSD.toFixed(2)} USD`}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
              <Truck size={22} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Proveedores</p>
              <p className="text-2xl font-black text-slate-800">{data.totalProveedores}</p>
            </div>
          </div>
        </div>
      )}

      {/* TABLA PRINCIPAL DE MOVIMIENTO Y REPOSICIÓN */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* BUSCADOR DENTRO DE LA TABLA */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Buscar por artículo, código de barras o proveedor..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="text-xs font-semibold text-slate-500">
            Mostrando <span className="font-bold text-slate-800">{articulosFiltrados.length}</span> de{' '}
            <span className="font-bold text-slate-800">{data?.articulos?.length || 0}</span> artículos a reponer
          </div>
        </div>

        {/* TABLA CON FLUJO: HABÍAN -> SE MOVIERON -> QUEDAN -> ÓPTIMO -> A REPONER */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3">Artículo</th>
                {/* COLUMNAS DE FLUJO DE MOVIMIENTO */}
                <th className="py-3 px-2 text-center bg-slate-100/60" title="Stock estimado al inicio del período">
                  Habían
                </th>
                <th className="py-3 px-2 text-center bg-indigo-50/50 text-indigo-700" title="Unidades vendidas en el período seleccionado">
                  Se Movieron
                </th>
                <th className="py-3 px-2 text-center bg-slate-100/70 text-slate-700" title="Stock actual disponible en tienda">
                  Quedan
                </th>
                <th className="py-3 px-2 text-center bg-sky-50/50 text-sky-800" title="Stock óptimo sugerido para la tienda">
                  Óptimo
                </th>
                <th className="py-3 px-2 text-center bg-emerald-50/60 text-emerald-800" title="Cantidad exacta a pedir al proveedor">
                  A Reponer
                </th>
                <th className="py-3 px-2 text-center">Días en 0</th>
                <th className="py-3 px-2 text-center">Prioridad</th>
                <th className="py-3 px-3 text-right">Costo Unitario</th>
                <th className="py-3 px-3 text-right">Subtotal</th>
                <th className="py-3 px-3">Último Proveedor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {articulosFiltrados.map((art) => (
                <tr key={art.articuloId} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-3 font-mono font-bold text-indigo-600">
                    {art.codigoArticulo}
                  </td>
                  <td className="py-3 px-3 font-bold text-slate-800 max-w-xs">
                    <div>{art.nombreArticulo}</div>
                    {art.stockMinimo > 0 && (
                      <span className="text-[10px] text-slate-400 font-normal">
                        Mín. seguridad: {art.stockMinimo}
                      </span>
                    )}
                  </td>

                  {/* 1. Habían (Stock Inicial) */}
                  <td className="py-3 px-2 text-center bg-slate-50/50 font-bold text-slate-700">
                    {art.stockInicial}
                  </td>

                  {/* 2. Se Movieron (Ventas) */}
                  <td className="py-3 px-2 text-center bg-indigo-50/30">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200">
                      {art.cantidadVendidaPeriodo}
                    </span>
                  </td>

                  {/* 3. Quedan (Stock Actual) */}
                  <td className="py-3 px-2 text-center bg-slate-50/30">
                    {art.existenciaActual <= 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-100 text-rose-700 border border-rose-200" title="Agotado: existencia 0">
                        0 <span className="text-[9px] font-normal opacity-80">(cero)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-800 border border-amber-300" title={`Poca existencia: ${art.existenciaActual} unidades disponibles`}>
                        {art.existenciaActual} <span className="text-[9px] font-normal opacity-80">(bajo)</span>
                      </span>
                    )}
                  </td>

                  {/* 4. Stock Óptimo */}
                  <td className="py-3 px-2 text-center bg-sky-50/30 font-mono font-black text-sky-800">
                    {art.stockOptimo}
                  </td>

                  {/* 5. A Reponer (Pedido sugerido) */}
                  <td className="py-3 px-2 text-center bg-emerald-50/40">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                      +{art.sugeridoReponer}
                    </span>
                  </td>

                  {/* Días Agotado */}
                  <td className="py-3 px-2 text-center font-medium text-slate-600">
                    {art.diasAgotado !== null ? (
                      <span className={`text-[11px] font-bold ${art.diasAgotado >= 7 ? 'text-rose-600' : 'text-slate-600'}`}>
                        {art.diasAgotado} d
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>

                  {/* Prioridad */}
                  <td className="py-3 px-2 text-center">
                    {art.prioridad === 'ALTA' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                        <Flame size={10} /> ALTA
                      </span>
                    )}
                    {art.prioridad === 'MEDIA' && (
                      <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        MEDIA
                      </span>
                    )}
                    {art.prioridad === 'BAJA' && (
                      <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600">
                        BAJA
                      </span>
                    )}
                  </td>

                  {/* Costo Unitario */}
                  <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">
                    {monedaDefecto === 'COP'
                      ? `$${Math.round(art.costoCompraCOP).toLocaleString('es-CO')}`
                      : `$${art.costoCompraUSD.toFixed(2)}`}
                  </td>

                  {/* Subtotal Estimado */}
                  <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">
                    {monedaDefecto === 'COP'
                      ? `$${art.subtotalEstimadoCOP.toLocaleString('es-CO')}`
                      : `$${art.subtotalEstimadoUSD.toFixed(2)}`}
                  </td>

                  {/* Proveedor */}
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-700 truncate max-w-xs" title={art.ultimoProveedor}>
                      {art.ultimoProveedor}
                    </div>
                    {art.ultimaCompraFecha && (
                      <div className="text-[10px] text-slate-400">
                        Última compra: {art.ultimaCompraFecha}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {articulosFiltrados.length === 0 && !cargando && (
          <div className="p-10 text-center text-slate-400 text-xs font-medium space-y-2">
            <PackageX size={32} className="mx-auto text-slate-300" />
            <p>No se encontraron artículos para reposición con los criterios y filtros seleccionados.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReporteArticulosEnCeroPage;
