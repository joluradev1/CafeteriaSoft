import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import {
  TrendingUp,
  ChevronRight,
  DollarSign,
  Package,
  Layers,
  PieChart,
  RefreshCw,
  Search,
  CheckCircle2,
  Boxes
} from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';

interface ResumenInventario {
  costoTotalUSD: number;
  ventaTotalUSD: number;
  utilidadPotencialUSD: number;
  margenPotencialPorcentaje: number;
  totalArticulosConStock: number;
  totalUnidadesEnStock: number;
}

interface ResumenVentas {
  totalIngresoUSD: number;
  totalCostoUSD: number;
  totalGananciaUSD: number;
  margenRealPorcentaje: number;
  totalMermasUSD?: number;
  totalRegistrosMerma?: number;
  utilidadNetaDespuesMermasUSD?: number;
}

export const RentabilidadPage = () => {
  const { formatPrecio, monedaDefecto, monedasActivas } = useCurrency();
  const [datos, setDatos] = useState<any[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [busqueda, setBusqueda] = useState<string>('');

  const [resumenInv, setResumenInv] = useState<ResumenInventario>({
    costoTotalUSD: 0,
    ventaTotalUSD: 0,
    utilidadPotencialUSD: 0,
    margenPotencialPorcentaje: 0,
    totalArticulosConStock: 0,
    totalUnidadesEnStock: 0,
  });

  const [resumenVts, setResumenVts] = useState<ResumenVentas>({
    totalIngresoUSD: 0,
    totalCostoUSD: 0,
    totalGananciaUSD: 0,
    margenRealPorcentaje: 0,
  });

  const cargarDatos = async () => {
    setCargando(true);
    try {
      const res = await api.get('/reportes/ganancias');
      if (res.data) {
        if (Array.isArray(res.data)) {
          setDatos(res.data);
          const totalGan = res.data.reduce((acc, it) => acc + (Number(it.UtilidadReal) || 0), 0);
          const totalIng = res.data.reduce((acc, it) => acc + (Number(it.IngresoTotal) || 0), 0);
          const totalCos = res.data.reduce((acc, it) => acc + (Number(it.CostoTotal) || 0), 0);
          setResumenVts({
            totalIngresoUSD: totalIng,
            totalCostoUSD: totalCos,
            totalGananciaUSD: totalGan,
            margenRealPorcentaje: totalIng > 0 ? (totalGan / totalIng) * 100 : 0,
          });
        } else {
          setDatos(res.data.ganancias || []);
          if (res.data.resumenInventario) setResumenInv(res.data.resumenInventario);
          if (res.data.resumenVentas) setResumenVts(res.data.resumenVentas);
        }
      }
    } catch (error) {
      console.error('Error cargando reporte de ganancias y rentabilidad:', error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const datosFiltrados = useMemo(() => {
    if (!busqueda.trim()) return datos;
    const q = busqueda.toLowerCase().trim();
    return datos.filter((item) =>
      (item.Producto || '').toLowerCase().includes(q)
    );
  }, [datos, busqueda]);

  // Componente para desglose en monedas activas
  const DesgloseMonedas = ({ montoUSD, colorScheme = 'slate' }: { montoUSD: number; colorScheme?: 'slate' | 'indigo' | 'emerald' | 'amber' }) => {
    if (monedasActivas.length <= 1) return null;

    const bgMap = {
      slate: 'bg-slate-50 text-slate-700 border-slate-200/80',
      indigo: 'bg-indigo-50/80 text-indigo-700 border-indigo-200/60',
      emerald: 'bg-emerald-50/80 text-emerald-800 border-emerald-200/60',
      amber: 'bg-amber-50/80 text-amber-800 border-amber-200/60',
    };

    return (
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
        {monedasActivas.map((m) => (
          <span
            key={m}
            className={`inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-lg border font-semibold ${bgMap[colorScheme]}`}
          >
            <span className="opacity-60 text-[9px] uppercase font-bold">{m}:</span>
            <span>{formatPrecio(montoUSD, m)}</span>
          </span>
        ))}
      </div>
    );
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
            <span className="text-slate-700">Rentabilidad</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <TrendingUp size={24} className="text-indigo-600" />
            Reporte de Rentabilidad y Valoración
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Valoración del inventario en almacén y ganancias obtenidas en monedas activas
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={cargarDatos}
            disabled={cargando}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all shadow-xs active:scale-95 flex items-center gap-2 text-xs font-bold disabled:opacity-50"
            title="Actualizar datos"
          >
            <RefreshCw size={15} className={cargando ? 'animate-spin' : ''} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* METRIC STAT CARDS - RECUADROS SEPARADOS MULTIMONEDA */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* 1. COSTO TOTAL DEL INVENTARIO */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Package size={14} className="text-slate-500" />
                Costo Total Inventario
              </span>
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center font-bold">
                <Boxes size={16} />
              </div>
            </div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight font-mono">
              {formatPrecio(resumenInv.costoTotalUSD)}
            </h2>
            <p className="text-[11px] text-slate-400 font-medium mt-1">
              {resumenInv.totalUnidadesEnStock.toLocaleString('es-CO')} unds. en{' '}
              {resumenInv.totalArticulosConStock} productos
            </p>
          </div>
          <DesgloseMonedas montoUSD={resumenInv.costoTotalUSD} colorScheme="slate" />
        </div>

        {/* 2. VALOR A PRECIO DE VENTA */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp size={14} className="text-indigo-500" />
                Valor Precio de Venta
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                <Layers size={16} />
              </div>
            </div>
            <h2 className="text-2xl font-black text-indigo-600 tracking-tight font-mono">
              {formatPrecio(resumenInv.ventaTotalUSD)}
            </h2>
            <p className="text-[11px] text-indigo-400 font-medium mt-1">
              Valor comercial total de la existencia
            </p>
          </div>
          <DesgloseMonedas montoUSD={resumenInv.ventaTotalUSD} colorScheme="indigo" />
        </div>

        {/* 3. UTILIDAD POTENCIAL DEL INVENTARIO */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <PieChart size={14} className="text-amber-500" />
                Utilidad Potencial Stock
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                <DollarSign size={16} />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-2xl font-black text-amber-600 tracking-tight font-mono">
                {formatPrecio(resumenInv.utilidadPotencialUSD)}
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-mono">
                {resumenInv.margenPotencialPorcentaje.toFixed(1)}%
              </span>
            </div>
            <p className="text-[11px] text-amber-600/70 font-medium mt-1">
              Ganancia estimada al liquidar inventario
            </p>
          </div>
          <DesgloseMonedas montoUSD={resumenInv.utilidadPotencialUSD} colorScheme="amber" />
        </div>

        {/* 4. UTILIDAD REAL EN VENTAS (COBRADA) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-emerald-500" />
                Utilidad Real en Ventas
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                <DollarSign size={16} />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono">
                {formatPrecio(resumenVts.totalGananciaUSD)}
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono">
                {resumenVts.margenRealPorcentaje.toFixed(1)}%
              </span>
            </div>
            <p className="text-[11px] text-emerald-600/70 font-medium mt-1">
              Ganancia neta sobre ventas activas
            </p>
          </div>
          <DesgloseMonedas montoUSD={resumenVts.totalGananciaUSD} colorScheme="emerald" />
        </div>
      </div>

      {/* RESUMEN DE IMPACTO DE MERMAS Y UTILIDAD NETA DE CAFETERÍA */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-rose-50/70 rounded-2xl p-5 border border-rose-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-black text-rose-700 uppercase tracking-wider">
                Costo Total de Mermas y Desperdicios Registrados
              </span>
              <h3 className="text-2xl font-black text-rose-700 font-mono mt-1">
                -{formatPrecio(Number(resumenVts.totalMermasUSD || 0))}
              </h3>
              <p className="text-xs text-rose-600/80 font-medium mt-0.5">
                {Number(resumenVts.totalRegistrosMerma || 0)} eventos registrados (helado derretido, vencimientos, calibración, etc.)
              </p>
            </div>
            <Link
              to="/mermas"
              className="px-3.5 py-2 bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold shadow-2xs transition-colors"
            >
              Ver Control de Mermas →
            </Link>
          </div>
          <DesgloseMonedas montoUSD={Number(resumenVts.totalMermasUSD || 0)} colorScheme="slate" />
        </div>

        <div className="bg-emerald-50/70 rounded-2xl p-5 border border-emerald-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-black text-emerald-800 uppercase tracking-wider">
              Utilidad Neta Final (Ganancia en Ventas − Mermas)
            </span>
            <h3 className="text-2xl font-black text-emerald-700 font-mono mt-1">
              {formatPrecio(
                resumenVts.utilidadNetaDespuesMermasUSD !== undefined
                  ? Number(resumenVts.utilidadNetaDespuesMermasUSD)
                  : Number(resumenVts.totalGananciaUSD || 0) - Number(resumenVts.totalMermasUSD || 0)
              )}
            </h3>
            <p className="text-xs text-emerald-700/80 font-medium mt-0.5">
              Rentabilidad real descontando pérdidas operativas y mermas de cafetería/heladería
            </p>
          </div>
          <DesgloseMonedas
            montoUSD={
              resumenVts.utilidadNetaDespuesMermasUSD !== undefined
                ? Number(resumenVts.utilidadNetaDespuesMermasUSD)
                : Number(resumenVts.totalGananciaUSD || 0) - Number(resumenVts.totalMermasUSD || 0)
            }
            colorScheme="emerald"
          />
        </div>
      </div>

      {/* TABLE DATA & PRODUCT BREAKDOWN */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* BARRA SUPERIOR DE BÚSQUEDA Y ESTADÍSTICAS */}
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar producto por nombre..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>Mostrando:</span>
            <span className="font-bold text-slate-700 bg-white px-2 py-0.5 rounded-md border border-slate-200">
              {datosFiltrados.length} de {datos.length} productos
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-5">Producto</th>
                <th className="py-3.5 px-5 text-center">Unidades Vendidas</th>
                <th className="py-3.5 px-5 text-right">Ingresos Totales</th>
                <th className="py-3.5 px-5 text-right">Costos Totales</th>
                <th className="py-3.5 px-5 text-right">Margen</th>
                <th className="py-3.5 px-5 text-right">Utilidad Real ({monedaDefecto})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {datosFiltrados.map((d, i) => {
                const ingreso = Number(d.IngresoTotal) || 0;
                const costo = Number(d.CostoTotal) || 0;
                const utilidad = Number(d.UtilidadReal) || 0;
                const margen = ingreso > 0 ? (utilidad / ingreso) * 100 : 0;

                return (
                  <tr key={d.ArticuloId || i} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5 font-bold text-slate-800 uppercase">
                      {d.Producto}
                    </td>
                    <td className="py-3.5 px-5 text-center font-mono font-semibold text-slate-600">
                      {Number(d.UnidadesVendidas || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-medium text-slate-700">
                      {formatPrecio(ingreso)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-medium text-slate-500">
                      {formatPrecio(costo)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-bold">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] ${
                          margen >= 30
                            ? 'bg-emerald-50 text-emerald-700'
                            : margen > 0
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {margen.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-black text-emerald-600 text-sm">
                      +{formatPrecio(utilidad)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {datosFiltrados.length === 0 && (
          <div className="p-12 text-center text-slate-400 text-xs font-medium">
            {cargando ? (
              <span className="flex items-center justify-center gap-2">
                <RefreshCw size={16} className="animate-spin text-indigo-500" />
                Cargando datos de rentabilidad...
              </span>
            ) : (
              'No se encontraron productos en el reporte de rentabilidad.'
            )}
          </div>
        )}
      </div>
    </div>
  );
};