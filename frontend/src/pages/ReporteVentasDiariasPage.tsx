import React, { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  CalendarRange,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Undo2,
  TrendingUp,
  Layers,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

import { useCurrency } from '../context/CurrencyContext';
import { descargarYGuardarArchivo } from '../utils/fileDownloader';

export type FilaVentaDiaria = {
  fechaVenta: string;
  fechaAnulacion?: string | null;
  numeroFactura: string;
  articuloId: number;
  codigoArticulo: string;
  nombreArticulo: string;
  cantidad: number;
  cantidadOriginal?: number;
  precioVenta: number;
  precioOriginal?: number;
  descuentoOferta?: number;
  ofertaId?: number | null;
  descuentoVentaUSD?: number;
  descuentoPorcentaje?: number;
  importeLinea: number;
  importeOriginal?: number;
  existenciaAlReporte: number;
  esDevolucion?: boolean;
  esAnulada?: boolean;
};

type RespuestaReporte = {
  desde: string;
  hasta: string;
  generadoEn: string;
  filas: FilaVentaDiaria[];
  totalGeneral: number;
  totalVentasBrutas?: number;
  totalDevoluciones?: number;
  totalDescuentos?: number;
  facturasConDescuento?: number;
  unidadesVendidas?: number;
  unidadesDevueltas?: number;
  unidadesNetas?: number;
  conteoDevoluciones?: number;
};

function hoyISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const fmtFecha = (v: string | Date) => {
  try {
    return new Date(v).toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return String(v);
  }
};

export const ReporteVentasDiariasPage = () => {
  const { formatPrecio, monedaDefecto } = useCurrency();

  const [desde, setDesde] = useState(hoyISO());
  const [hasta, setHasta] = useState(hoyISO());
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RespuestaReporte | null>(null);
  const [filtroTipo, setFiltroTipo] = useState<'TODOS' | 'VENTAS' | 'DEVOLUCIONES'>('TODOS');
  const [descargando, setDescargando] = useState<'excel' | 'pdf' | null>(null);
  const [notificacion, setNotificacion] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await api.get<RespuestaReporte>('/reportes/ventas-diarias', {
        params: { desde, hasta },
      });
      setData(res.data);
    } catch (e: unknown) {
      const ax = e as { response?: { data?: { mensaje?: string; detalle?: string } } };
      const msg =
        ax.response?.data?.mensaje ||
        ax.response?.data?.detalle ||
        'No se pudo cargar el reporte.';
      setError(msg);
      setData(null);
    } finally {
      setCargando(false);
    }
  }, [desde, hasta]);

  // Helper robusto para determinar si una fila es devolución
  const esFilaDevolucion = (r: FilaVentaDiaria) => {
    return Boolean(
      r.esDevolucion ||
      r.esAnulada ||
      (r.numeroFactura && String(r.numeroFactura).toUpperCase().startsWith('ANULADA-'))
    );
  };

  // Normalizar filas asegurando que las devoluciones queden identificadas y descontadas
  const filasProcesadas = useMemo(() => {
    return (data?.filas ?? []).map((r) => {
      const esDev = esFilaDevolucion(r);
      const importeOriginal = Math.abs(Number(r.importeOriginal ?? r.importeLinea) || 0);
      const cantidadOriginal = Math.abs(Number(r.cantidadOriginal ?? r.cantidad) || 0);
      const importeLinea = esDev ? 0 : importeOriginal;
      const cantidad = esDev ? 0 : cantidadOriginal;

      return {
        ...r,
        esDevolucion: esDev,
        importeOriginal,
        cantidadOriginal,
        importeLinea,
        cantidad,
      };
    });
  }, [data]);

  // Totales calculados en el cliente de forma reactiva y exacta
  const { 
    totalVentasBrutasMonto, 
    totalDevolucionesMonto, 
    totalDescuentosMonto, 
    facturasConDescuentoCount, 
    totalGeneralNeto, 
    unidadesNetasTotal, 
    conteoDevoluciones 
  } = useMemo(() => {
    let brutas = 0;
    let dev = 0;
    let undVendidas = 0;
    const facturasDev = new Set<string>();

    for (const r of filasProcesadas) {
      if (r.esDevolucion) {
        dev += r.importeOriginal;
        facturasDev.add(r.numeroFactura);
      } else {
        brutas += r.importeOriginal;
        undVendidas += r.cantidadOriginal;
      }
    }

    const descuentos = Number(data?.totalDescuentos ?? 0);
    const factDesc = Number(data?.facturasConDescuento ?? 0);

    return {
      totalVentasBrutasMonto: brutas + dev,
      totalDevolucionesMonto: dev,
      totalDescuentosMonto: descuentos,
      facturasConDescuentoCount: factDesc,
      totalGeneralNeto: Math.max(0, brutas - descuentos), // Ventas activas restantes - Descuentos otorgados
      unidadesNetasTotal: undVendidas,
      conteoDevoluciones: facturasDev.size,
    };
  }, [filasProcesadas, data]);

  const filasTabla = useMemo(() => {
    if (filtroTipo === 'VENTAS') return filasProcesadas.filter((f) => !f.esDevolucion);
    if (filtroTipo === 'DEVOLUCIONES') return filasProcesadas.filter((f) => f.esDevolucion);
    return filasProcesadas;
  }, [filasProcesadas, filtroTipo]);

  const exportarExcel = async () => {
    if (!data) return;
    setDescargando('excel');
    setNotificacion(null);
    try {
      const hoja = [
        ['Reporte de Ventas Diarias por Periodo (Descontando Devoluciones y Descuentos)'],
        ['Desde', data.desde],
        ['Hasta', data.hasta],
        ['Generado', data.generadoEn],
        [],
        [
          'Fecha',
          'Factura',
          'Tipo / Estado',
          'Código',
          'Artículo',
          'Cantidad',
          'Precio Venta',
          'Descuento Otorgado',
          'Importe Efectivo',
          'Importe Original',
          'Existencia (al generar)',
        ],
        ...filasProcesadas.map((r) => [
          fmtFecha(r.fechaVenta as unknown as string),
          r.numeroFactura,
          r.esDevolucion ? 'DEVOLUCIÓN / ANULADA' : 'VENTA ACTIVA',
          r.codigoArticulo,
          r.nombreArticulo,
          r.cantidad,
          r.precioVenta,
          r.descuentoVentaUSD ? `-$${r.descuentoVentaUSD.toFixed(2)} (${r.descuentoPorcentaje}%)` : (r.descuentoOferta ? `-$${r.descuentoOferta.toFixed(2)}` : '0.00'),
          r.importeLinea,
          r.importeOriginal ?? r.importeLinea,
          r.existenciaAlReporte,
        ]),
        [],
        ['Ventas Brutas', '', '', '', '', '', '', '', totalVentasBrutasMonto, '', ''],
        ['Total Descuentos Otorgados', '', '', '', '', '', '', '', -totalDescuentosMonto, '', ''],
        ['Total Devoluciones Descontadas', '', '', '', '', '', '', '', -totalDevolucionesMonto, '', ''],
        ['TOTAL GENERAL NETO', '', '', '', '', '', '', '', totalGeneralNeto, '', ''],
      ];
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(hoja);
      XLSX.utils.book_append_sheet(wb, ws, 'Ventas');
      const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
      const nombre = `ventas_${data.desde}_${data.hasta}.xlsx`;

      const res = await descargarYGuardarArchivo(nombre, base64, true);
      if (res.success) {
        setNotificacion({
          tipo: 'success',
          texto: `Archivo Excel guardado con éxito en Descargas (${nombre}) y abierto en su equipo.`
        });
      } else {
        setNotificacion({
          tipo: 'error',
          texto: res.error || 'No se pudo guardar el archivo Excel.'
        });
      }
    } catch (err: any) {
      console.error('Error generando Excel:', err);
      setNotificacion({
        tipo: 'error',
        texto: 'Error al generar Excel: ' + (err?.message || String(err))
      });
    } finally {
      setDescargando(null);
      setTimeout(() => setNotificacion(null), 8000);
    }
  };

  const exportarPdf = async () => {
    if (!data) return;
    setDescargando('pdf');
    setNotificacion(null);
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFontSize(14);
      doc.text('Reporte de ventas por periodo (Neto descontando devoluciones y descuentos)', 14, 16);
      doc.setFontSize(10);
      doc.text(`Desde: ${data.desde}  Hasta: ${data.hasta}`, 14, 23);
      doc.text(`Generado: ${fmtFecha(data.generadoEn)}`, 14, 29);

      autoTable(doc, {
        startY: 34,
        head: [
          [
            'Fecha',
            'Factura',
            'Estado',
            'Código',
            'Artículo',
            'Cant.',
            'P. venta',
            'Importe',
            'Exist.',
          ],
        ],
        body: filasProcesadas.map((r) => [
          fmtFecha(r.fechaVenta as unknown as string),
          r.numeroFactura,
          r.esDevolucion ? 'DEV/ANUL' : (r.descuentoVentaUSD ? `VENTA (-${r.descuentoPorcentaje}%)` : 'VENTA'),
          r.codigoArticulo,
          r.nombreArticulo,
          r.esDevolucion ? `(${r.cantidadOriginal ?? 1})` : String(r.cantidad),
          formatPrecio(r.precioVenta),
          r.esDevolucion ? `-${formatPrecio(r.importeOriginal ?? 0)}` : formatPrecio(r.importeLinea),
          String(r.existenciaAlReporte),
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [30, 41, 59] },
      });

      const docExt = doc as jsPDF & { lastAutoTable?: { finalY: number } };
      const y = (docExt.lastAutoTable?.finalY ?? 36) + 8;
      doc.setFontSize(10);
      doc.text(`Ventas Brutas: ${formatPrecio(totalVentasBrutasMonto)}`, 14, y);
      if (totalDescuentosMonto > 0) {
        doc.text(`Descuentos Otorgados: -${formatPrecio(totalDescuentosMonto)} (${facturasConDescuentoCount} facturas)`, 14, y + 6);
      }
      doc.text(`Devoluciones Descontadas: -${formatPrecio(totalDevolucionesMonto)} (${conteoDevoluciones} facturas)`, 14, y + (totalDescuentosMonto > 0 ? 12 : 6));
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(`Total General Neto: ${formatPrecio(totalGeneralNeto)}`, 14, y + (totalDescuentosMonto > 0 ? 19 : 13));

      const base64 = doc.output('datauristring').split(',')[1];
      const nombre = `ventas_${data.desde}_${data.hasta}.pdf`;

      const res = await descargarYGuardarArchivo(nombre, base64, true);
      if (res.success) {
        setNotificacion({
          tipo: 'success',
          texto: `Archivo PDF guardado con éxito en Descargas (${nombre}) y abierto en su equipo.`
        });
      } else {
        setNotificacion({
          tipo: 'error',
          texto: res.error || 'No se pudo guardar el archivo PDF.'
        });
      }
    } catch (err: any) {
      console.error('Error generando PDF:', err);
      setNotificacion({
        tipo: 'error',
        texto: 'Error al generar PDF: ' + (err?.message || String(err))
      });
    } finally {
      setDescargando(null);
      setTimeout(() => setNotificacion(null), 8000);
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
            <span className="text-slate-300">/</span>
            <span className="text-slate-700">Ventas Diarias</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <CalendarRange size={24} className="text-indigo-600" />
            Reporte de Ventas Diarias
          </h1>
        </div>

        {data && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={descargando !== null}
              onClick={exportarExcel}
              className="btn-soft-success py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {descargando === 'excel' ? (
                <Loader2 size={15} className="animate-spin text-emerald-600" />
              ) : (
                <FileSpreadsheet size={15} />
              )}
              {descargando === 'excel' ? 'Descargando...' : 'Excel'}
            </button>
            <button
              type="button"
              disabled={descargando !== null}
              onClick={exportarPdf}
              className="btn-soft-danger py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {descargando === 'pdf' ? (
                <Loader2 size={15} className="animate-spin text-rose-600" />
              ) : (
                <FileText size={15} />
              )}
              {descargando === 'pdf' ? 'Descargando...' : 'PDF'}
            </button>
          </div>
        )}
      </div>

      {/* NOTIFICACIÓN DE DESCARGA */}
      {notificacion && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 animate-in fade-in duration-200 shadow-xs ${
            notificacion.tipo === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs font-bold">
            {notificacion.tipo === 'success' ? (
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle size={18} className="text-rose-600 shrink-0" />
            )}
            <span>{notificacion.texto}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotificacion(null)}
            className="text-xs font-black underline hover:opacity-80 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* FILTER BAR */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
            Fecha Desde
          </label>
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
            Fecha Hasta
          </label>
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <button
          type="button"
          onClick={cargar}
          disabled={cargando}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow-md shadow-indigo-500/20 transition-all active:scale-95 disabled:opacity-50"
        >
          {cargando ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <RefreshCw size={16} />
          )}
          Consultar
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl text-xs font-bold">
          {error}
        </div>
      )}

      {/* SUMMARY CARDS (DESCONTANDO DEVOLUCIONES Y DESCUENTOS) */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* TOTAL GENERAL NETO */}
          <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-xs relative overflow-hidden bg-gradient-to-br from-white via-white to-emerald-50/40">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" />
                Total Neto Periodo
              </p>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-mono">
                {monedaDefecto}
              </span>
            </div>
            <h3 className="text-2xl font-black text-emerald-600 tracking-tight mt-0.5">
              {formatPrecio(totalGeneralNeto)}
            </h3>
            <p className="text-[11px] text-slate-400 font-medium mt-1">
              Ventas Brutas menos Descuentos y Devoluciones
            </p>
          </div>

          {/* VENTAS BRUTAS */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp size={13} className="text-indigo-600" />
                Ventas Brutas
              </p>
            </div>
            <h3 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
              {formatPrecio(totalVentasBrutasMonto)}
            </h3>
            <p className="text-[11px] text-slate-400 font-medium mt-1">
              Total bruto facturado
            </p>
          </div>

          {/* DESCUENTOS OTORGADOS */}
          <div className={`p-5 rounded-2xl border shadow-xs transition-all ${
            totalDescuentosMonto > 0
              ? 'bg-gradient-to-br from-white via-white to-amber-50/50 border-amber-200/80'
              : 'bg-white border-slate-200/80'
          }`}>
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-extrabold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                🏷️ Descuentos Otorgados
              </p>
              {facturasConDescuentoCount > 0 && (
                <span className="text-[10px] font-extrabold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-mono">
                  {facturasConDescuentoCount} {facturasConDescuentoCount === 1 ? 'fact.' : 'fact.'}
                </span>
              )}
            </div>
            <h3 className="text-2xl font-black text-amber-600 tracking-tight mt-0.5">
              {totalDescuentosMonto > 0 ? `-${formatPrecio(totalDescuentosMonto)}` : formatPrecio(0)}
            </h3>
            <p className="text-[11px] text-slate-400 font-medium mt-1">
              Descuentos autorizados
            </p>
          </div>

          {/* DEVOLUCIONES / ANULADAS */}
          <div className={`p-5 rounded-2xl border shadow-xs transition-all ${
            totalDevolucionesMonto > 0
              ? 'bg-gradient-to-br from-white via-white to-rose-50/50 border-rose-200/80'
              : 'bg-white border-slate-200/80'
          }`}>
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-extrabold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                <Undo2 size={13} className="text-rose-600" />
                Devoluciones
              </p>
              {conteoDevoluciones > 0 && (
                <span className="text-[10px] font-extrabold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                  {conteoDevoluciones} {conteoDevoluciones === 1 ? 'factura' : 'facturas'}
                </span>
              )}
            </div>
            <h3 className="text-2xl font-black text-rose-600 tracking-tight mt-0.5">
              {totalDevolucionesMonto > 0 ? `-${formatPrecio(totalDevolucionesMonto)}` : formatPrecio(0)}
            </h3>
            <p className="text-[11px] text-slate-400 font-medium mt-1">
              Facturas anuladas/devueltas
            </p>
          </div>

          {/* UNIDADES NETAS VENDIDAS */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Layers size={13} className="text-blue-600" />
                Unidades Netas
              </p>
            </div>
            <h3 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
              {unidadesNetasTotal} <span className="text-xs font-semibold text-slate-400">und</span>
            </h3>
            <p className="text-[11px] text-slate-400 font-medium mt-1">
              Balance neto de mercancía
            </p>
          </div>
        </div>
      )}

      {/* FILTER TABS & TABLE */}
      {data && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {/* TAB BAR FILTER */}
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/40">
            <div className="flex items-center gap-1.5 p-1 bg-slate-200/60 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setFiltroTipo('TODOS')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  filtroTipo === 'TODOS'
                    ? 'bg-white text-slate-800 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Todos los Movimientos ({filasProcesadas.length})
              </button>
              <button
                type="button"
                onClick={() => setFiltroTipo('VENTAS')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  filtroTipo === 'VENTAS'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-500 hover:text-emerald-700'
                }`}
              >
                Solo Ventas Activas ({filasProcesadas.filter((f) => !f.esDevolucion).length})
              </button>
              <button
                type="button"
                onClick={() => setFiltroTipo('DEVOLUCIONES')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  filtroTipo === 'DEVOLUCIONES'
                    ? 'bg-white text-rose-700 shadow-xs'
                    : 'text-slate-500 hover:text-rose-700'
                }`}
              >
                <Undo2 size={13} />
                Solo Devoluciones ({filasProcesadas.filter((f) => f.esDevolucion).length})
              </button>
            </div>

            {totalDevolucionesMonto > 0 && (
              <div className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200/80 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                <AlertCircle size={14} />
                Las devoluciones están descontadas automáticamente del Total Neto.
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-5">Fecha</th>
                  <th className="py-3.5 px-5">Factura</th>
                  <th className="py-3.5 px-5">Código</th>
                  <th className="py-3.5 px-5">Artículo</th>
                  <th className="py-3.5 px-5 text-center">Cant.</th>
                  <th className="py-3.5 px-5 text-right">P. Venta</th>
                  <th className="py-3.5 px-5 text-right">Importe ({monedaDefecto})</th>
                  <th className="py-3.5 px-5 text-center">Exist. Actual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filasTabla.map((r, i) => {
                  const esDev = Boolean(r.esDevolucion);
                  return (
                    <tr
                      key={i}
                      className={`transition-colors ${
                        esDev
                          ? 'bg-rose-50/50 hover:bg-rose-50/80 border-l-4 border-l-rose-500'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 px-5 text-slate-500 font-medium">
                        {fmtFecha(r.fechaVenta)}
                      </td>
                      <td className="py-3.5 px-5 font-mono font-bold">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={esDev ? 'text-rose-700 line-through' : 'text-indigo-600'}>
                            {r.numeroFactura}
                          </span>
                          {esDev && (
                            <span className="px-2 py-0.5 bg-rose-100 text-rose-700 font-black text-[9px] rounded uppercase tracking-wider border border-rose-200">
                              DEVOLUCIÓN
                            </span>
                          )}
                          {!esDev && Boolean(r.descuentoVentaUSD && r.descuentoVentaUSD > 0) && (
                            <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 font-black text-[9px] rounded border border-amber-200" title={`Descuento aplicado: -$${r.descuentoVentaUSD?.toFixed(2)}`}>
                              -{r.descuentoPorcentaje}% DESC
                            </span>
                          )}
                          {!esDev && Boolean(r.descuentoOferta && r.descuentoOferta > 0) && (
                            <span className="px-1.5 py-0.5 bg-purple-100 text-purple-800 font-black text-[9px] rounded border border-purple-200" title={`Descuento por oferta: -$${r.descuentoOferta?.toFixed(2)}`}>
                              OFERTA
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 font-mono text-slate-600">
                        {r.codigoArticulo || '—'}
                      </td>
                      <td className="py-3.5 px-5 font-bold text-slate-800 uppercase">
                        <span className={esDev ? 'text-slate-600' : ''}>
                          {r.nombreArticulo}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-center font-bold">
                        {esDev ? (
                          <div className="flex items-center justify-center gap-1 text-rose-600">
                            <span className="line-through text-slate-400 font-normal">
                              {r.cantidadOriginal ?? 1}
                            </span>
                            <span className="text-[10px] font-black bg-rose-100 px-1 rounded">
                              (0)
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-800">{r.cantidad}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono text-slate-600">
                        {formatPrecio(r.precioVenta)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold">
                        {esDev ? (
                          <div>
                            <span className="text-slate-400 line-through text-[11px] mr-1.5 font-normal">
                              {formatPrecio(r.importeOriginal ?? 0)}
                            </span>
                            <span className="text-rose-600 font-black">
                              {formatPrecio(0)}
                            </span>
                            <div className="text-[9px] font-bold text-rose-500 uppercase">
                              Descontada
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-800">{formatPrecio(r.importeLinea)}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        <span className="bg-slate-100 border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-mono font-bold text-[10px]">
                          {r.existenciaAlReporte}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filasTabla.length === 0 && (
            <div className="p-12 text-center text-slate-400 text-xs font-semibold">
              No hay movimientos para el filtro seleccionado.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReporteVentasDiariasPage;
