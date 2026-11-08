import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import {
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Package,
  RefreshCw,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  Activity,
  Layers
} from 'lucide-react';

import { useCurrency } from '../context/CurrencyContext';

export const DashboardPage = () => {
  const { formatPrecio, monedaDefecto, monedasActivas } = useCurrency();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    totalVentas: 0,
    totalCompras: 0,
    cantidadVentas: 0,
    cantidadCompras: 0,
    productosBajoStock: 0,
    utilidadBruta: 0
  });

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/resumen');
      setData(res.data);
    } catch (error) {
      console.error('Error cargando dashboard', error);
      setData({
        totalVentas: 0,
        totalCompras: 0,
        cantidadVentas: 0,
        cantidadCompras: 0,
        productosBajoStock: 0,
        utilidadBruta: 0
      });
    } finally {
      setLoading(false);
    }
  };

  const formatMonto = (n: number) => formatPrecio(n);

  const MetricCard = ({
    title,
    value,
    icon: Icon,
    colorBg,
    colorText,
    badgeText,
    badgeType = 'success',
    isMoney = true
  }: any) => (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            {title}
          </span>
          <div className={`w-10 h-10 rounded-xl ${colorBg} ${colorText} flex items-center justify-center`}>
            <Icon size={20} />
          </div>
        </div>

        <div className="flex items-baseline justify-between mt-2">
          <h3 className="text-2xl font-black text-slate-800 tracking-tight font-mono">
            {isMoney ? formatMonto(value) : value}
          </h3>
          {badgeText && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                badgeType === 'success'
                  ? 'badge-soft-success'
                  : badgeType === 'warning'
                  ? 'badge-soft-warning'
                  : 'badge-soft-danger'
              }`}
            >
              {badgeType === 'success' ? (
                <ArrowUpRight size={12} />
              ) : (
                <ArrowDownRight size={12} />
              )}
              {badgeText}
            </span>
          )}
        </div>
      </div>

      {isMoney && monedasActivas.length > 1 && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-1">
          {monedasActivas.map((m) => (
            <span
              key={m}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-50 text-slate-600 font-semibold border border-slate-200/60"
            >
              <span className="opacity-60 uppercase text-[9px] mr-0.5">{m}:</span>
              {formatPrecio(value, m)}
            </span>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* PAGE BREADCRUMB & HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Link to="/dashboard" className="hover:text-indigo-600">
              Inicio
            </Link>
            <ChevronRight size={12} />
            <span className="text-slate-700">Dashboard</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">
            Panel de Control General
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-100/80 text-slate-600 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200/60">
            <Calendar size={14} className="text-indigo-500" />
            <span>
              {new Date().toLocaleDateString('es-CO', {
                weekday: 'long',
                day: 'numeric',
                month: 'long'
              })}
            </span>
          </div>

          <button
            type="button"
            onClick={fetchDashboardData}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-all shadow-xs active:scale-95 flex items-center gap-2 text-xs font-bold"
            title="Actualizar datos"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            <span className="hidden md:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* METRICS GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Total Ventas (Hoy)"
          value={data.totalVentas}
          icon={TrendingUp}
          colorBg="bg-emerald-50"
          colorText="text-emerald-600"
          badgeText="+12.5%"
          badgeType="success"
        />
        <MetricCard
          title="Total Compras (Hoy)"
          value={data.totalCompras}
          icon={ShoppingCart}
          colorBg="bg-amber-50"
          colorText="text-amber-600"
          badgeText="+4.2%"
          badgeType="warning"
        />
        <MetricCard
          title="Utilidad Estimada"
          value={data.utilidadBruta}
          icon={DollarSign}
          colorBg="bg-indigo-50"
          colorText="text-indigo-600"
          badgeText="+8.9%"
          badgeType="success"
        />
        <MetricCard
          title="Stock Crítico"
          value={data.productosBajoStock}
          icon={Package}
          colorBg="bg-rose-50"
          colorText="text-rose-600"
          badgeText="Atención"
          badgeType="danger"
          isMoney={false}
        />
      </div>

      {/* ANALYTICS & BALANCE SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* BALANCE CARDS (DARK VELZON THEME) */}
        <div className="lg:col-span-2 bg-gradient-to-br from-[#151529] via-[#1c1c38] to-[#25254d] rounded-2xl p-6 text-white shadow-xl border border-[#2d2d56] relative overflow-hidden flex flex-col justify-between">
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Activity size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-black tracking-wide">
                    Balance de Operaciones
                  </h2>
                  <p className="text-xs text-slate-400">
                    Resumen de flujo financiero de la farmacia
                  </p>
                </div>
              </div>
              <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                En Vivo
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-4">
              <div className="bg-white/5 backdrop-blur-sm p-4 rounded-xl border border-white/10">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Ingresado por Ventas (Hoy)
                </p>
                <p className="text-3xl font-black text-emerald-400 font-mono">
                  {formatMonto(data.totalVentas)}
                </p>
                {monedasActivas.length > 1 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-mono">
                    {monedasActivas.map((m) => (
                      <span
                        key={m}
                        className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-semibold"
                      >
                        <span className="opacity-60 text-[9px] mr-1">{m}:</span>
                        {formatPrecio(data.totalVentas, m)}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white/5 backdrop-blur-sm p-4 rounded-xl border border-white/10">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Invertido en Compras (Hoy)
                </p>
                <p className="text-3xl font-black text-amber-400 font-mono">
                  {formatMonto(data.totalCompras)}
                </p>
                {monedasActivas.length > 1 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-mono">
                    {monedasActivas.map((m) => (
                      <span
                        key={m}
                        className="px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 font-semibold"
                      >
                        <span className="opacity-60 text-[9px] mr-1">{m}:</span>
                        {formatPrecio(data.totalCompras, m)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 p-4 bg-white/5 rounded-xl border border-white/10">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-semibold text-slate-300">
                  Margen Bruto de Ventas (Hoy): <span className="font-mono text-emerald-400 font-bold">{formatMonto(data.utilidadBruta)}</span>
                </span>
                <span className="text-xs font-bold text-indigo-400 font-mono">
                  {data.totalVentas > 0
                    ? ((data.utilidadBruta / data.totalVentas) * 100).toFixed(1)
                    : '0.0'}
                  % margen
                </span>
              </div>
              <div className="w-full bg-slate-900/80 h-2.5 rounded-full overflow-hidden p-0.5">
                <div
                  className="bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${
                      data.totalVentas > 0
                        ? Math.min(
                            Math.max((data.utilidadBruta / data.totalVentas) * 100, 5),
                            100
                          )
                        : 0
                    }%`
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* RECENT ACTIVITY & ACTIONS */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
                <Layers size={18} className="text-indigo-500" />
                Actividad Reciente
              </h3>
              <span className="text-xs font-bold text-slate-400">Hoy</span>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-3.5 p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 font-black text-sm flex items-center justify-center shrink-0">
                  {data.cantidadVentas}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Ventas Realizadas
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Tickets generados en caja
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 font-black text-sm flex items-center justify-center shrink-0">
                  {data.cantidadCompras}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Facturas de Compra
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Mercancía recibida hoy
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <Link
              to="/reportes/ventas-diarias"
              className="w-full btn-soft-primary py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 text-center"
            >
              Ver Reportes Detallados
              <ChevronRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;