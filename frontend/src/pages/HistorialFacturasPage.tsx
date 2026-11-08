import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { Archive, ChevronRight, FileText, ShoppingBag, ShoppingCart } from 'lucide-react';
import { ModalFacturaDetalle } from '../components/ModalFacturaDetalle';

const formatCurrency = (amount: number | string) => {
  return Number(amount).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

import { useCurrency } from '../context/CurrencyContext';

export default function HistorialFacturasPage() {
  const { formatPrecio, tasaVES, tasaCOP } = useCurrency();
  const [tabInfo, setTabInfo] = useState<'VENTAS' | 'COMPRAS'>('VENTAS');
  const [historialVentas, setHistorialVentas] = useState<any[]>([]);
  const [historialCompras, setHistorialCompras] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const renderMontoCompra = (f: any) => {
    let moneda = String(f.Moneda || '').trim().toUpperCase();
    const total = Number(f.Total) || 0;

    if (!moneda) {
      if (f.TotalUSD && Number(f.TotalUSD) > 0 && total > Number(f.TotalUSD) * 2) {
        moneda = 'VES';
      } else {
        moneda = 'USD';
      }
    }

    if (moneda === 'VES') {
      const tasaEfectiva = Number(f.TasaCambio) > 1 ? Number(f.TasaCambio) : (tasaVES || 1);
      const totalUSD = f.TotalUSD ? Number(f.TotalUSD) : (tasaEfectiva > 0 ? total / tasaEfectiva : total);
      return (
        <div>
          <div className="flex items-center justify-end gap-1.5 font-mono text-slate-800">
            <span>Bs. {total.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            <span className="px-1.5 py-0.2 bg-amber-50 text-amber-700 font-extrabold text-[9px] rounded border border-amber-200">
              VES
            </span>
          </div>
          <div className="text-[10px] text-slate-400 font-semibold font-sans">
            ≈ ${totalUSD.toFixed(2)} USD (Tasa: {tasaEfectiva.toLocaleString('es-VE', { maximumFractionDigits: 2 })})
          </div>
        </div>
      );
    }

    if (moneda === 'COP') {
      const tasaEfectiva = Number(f.TasaCambio) > 1 ? Number(f.TasaCambio) : (tasaCOP || 1);
      const totalUSD = f.TotalUSD ? Number(f.TotalUSD) : (tasaEfectiva > 0 ? total / tasaEfectiva : total);
      return (
        <div>
          <div className="flex items-center justify-end gap-1.5 font-mono text-slate-800">
            <span>COP$ {total.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
            <span className="px-1.5 py-0.2 bg-blue-50 text-blue-700 font-extrabold text-[9px] rounded border border-blue-200">
              COP
            </span>
          </div>
          <div className="text-[10px] text-slate-400 font-semibold font-sans">
            ≈ ${totalUSD.toFixed(2)} USD
          </div>
        </div>
      );
    }

    // Moneda USD:
    const tasaEfectiva = Number(f.TasaCambio) > 1 ? Number(f.TasaCambio) : (tasaVES || 1);
    const equivalenteVES = total * tasaEfectiva;
    const tasaBCVVal = f.TasaBCV ? Number(f.TasaBCV) : null;
    return (
      <div>
        <div className="flex items-center justify-end gap-1.5 font-mono text-slate-800">
          <span>$ {total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</span>
          <span className="px-1.5 py-0.2 bg-emerald-50 text-emerald-700 font-extrabold text-[9px] rounded border border-emerald-200">
            USD
          </span>
        </div>
        <div className="text-[10px] text-slate-400 font-semibold font-sans">
          ≈ Bs. {equivalenteVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
          {tasaBCVVal && tasaBCVVal !== tasaEfectiva ? (
            <span className="text-blue-500 font-mono">(Tasa Prov: {tasaEfectiva} | BCV: {tasaBCVVal})</span>
          ) : (
            <span>(Tasa: {tasaEfectiva.toLocaleString('es-VE', { maximumFractionDigits: 2 })})</span>
          )}
        </div>
      </div>
    );
  };

  const [modalAbierto, setModalAbierto] = useState(false);
  const [facturaSeleccionada, setFacturaSeleccionada] = useState<{
    id: number;
    tipo: 'VENTA' | 'COMPRA';
    numeroFactura?: string;
  } | null>(null);

  useEffect(() => {
    cargarHistorial();
  }, [tabInfo]);

  const cargarHistorial = async () => {
    setLoading(true);
    try {
      if (tabInfo === 'VENTAS') {
        const res = await api.get('/ventas/historial');
        setHistorialVentas(res.data);
      } else {
        const res = await api.get('/compras/historial');
        setHistorialCompras(res.data);
      }
    } catch (error) {
      console.error('Error cargando historial', error);
    } finally {
      setLoading(false);
    }
  };

  const verDetalle = (id: number, tipo: 'VENTA' | 'COMPRA', numeroFactura?: string) => {
    setFacturaSeleccionada({ id, tipo, numeroFactura });
    setModalAbierto(true);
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
            <span className="text-slate-700">Historial Facturas</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <Archive size={24} className="text-indigo-600" />
            Historial de Facturas
          </h1>
        </div>

        {/* TAB SWITCHER VELZON STYLE */}
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200/60">
          <button
            onClick={() => setTabInfo('VENTAS')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              tabInfo === 'VENTAS'
                ? 'bg-white text-indigo-600 shadow-xs'
                : 'text-slate-500 hover:text-indigo-600'
            }`}
          >
            <ShoppingCart size={15} />
            Ventas
          </button>
          <button
            onClick={() => setTabInfo('COMPRAS')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              tabInfo === 'COMPRAS'
                ? 'bg-white text-indigo-600 shadow-xs'
                : 'text-slate-500 hover:text-indigo-600'
            }`}
          >
            <ShoppingBag size={15} />
            Compras
          </button>
        </div>
      </div>

      {/* TABLE DATA */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-5">Fecha</th>
                <th className="py-3.5 px-5">Factura Nº</th>
                <th className="py-3.5 px-5">
                  {tabInfo === 'VENTAS' ? 'Cliente' : 'Proveedor'}
                </th>
                <th className="py-3.5 px-5 text-right">Monto Total</th>
                <th className="py-3.5 px-5 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400 font-bold">
                    Cargando historial...
                  </td>
                </tr>
              ) : (
                (tabInfo === 'VENTAS' ? historialVentas : historialCompras).map(
                  (f) => {
                    const esAnulada = f.NumeroFactura?.startsWith('ANULADA-');
                    return (
                      <tr
                        key={f.Id}
                        className={`transition-colors group cursor-pointer ${
                          esAnulada ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-slate-50/80'
                        }`}
                        onClick={() =>
                          verDetalle(f.Id, tabInfo === 'VENTAS' ? 'VENTA' : 'COMPRA', f.NumeroFactura)
                        }
                      >
                        <td className="py-3.5 px-5 text-slate-500 font-medium">
                          {new Date(f.Fecha).toLocaleString('es-VE', {
                            dateStyle: 'short',
                            timeStyle: 'short'
                          })}
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2">
                            <span className={`font-bold font-mono ${esAnulada ? 'text-red-600 line-through' : 'text-indigo-600'}`}>
                              {f.NumeroFactura}
                            </span>
                            {esAnulada && (
                              <span className="px-2 py-0.5 bg-red-100 text-red-700 font-extrabold text-[10px] rounded-md uppercase tracking-wider border border-red-200">
                                ANULADA
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-slate-800 uppercase">
                            {tabInfo === 'VENTAS' ? f.ClienteNombre : f.ProveedorNombre}
                          </div>
                          <div className="text-[10px] text-slate-400 font-medium">
                            {tabInfo === 'VENTAS'
                              ? f.ClienteDocumento
                              : f.ProveedorDocumento}
                          </div>
                        </td>
                        <td className={`py-3.5 px-5 text-right font-black font-mono text-sm ${esAnulada ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                          {tabInfo === 'VENTAS' ? (() => {
                            const tot = Number(f.TotalUSD ?? f.Total);
                            const esLegacy = (f.TotalUSD === null || f.TotalUSD === undefined) && tot > 500;
                            const totUsd = esLegacy ? (tot / (f.TasaCOP || tasaCOP || 4000)) : tot;
                            return formatPrecio(totUsd);
                          })() : renderMontoCompra(f)}
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          <span className="btn-soft-primary py-1.5 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1">
                            <FileText size={13} />
                            Ver Detalle
                          </span>
                        </td>
                      </tr>
                    );
                  }
                )
              )}
            </tbody>
          </table>
        </div>

        {(tabInfo === 'VENTAS' ? historialVentas : historialCompras).length ===
          0 &&
          !loading && (
            <div className="p-12 text-center text-slate-400 text-xs font-medium">
              No hay facturas registradas en este período.
            </div>
          )}
      </div>

      <ModalFacturaDetalle
        abierto={modalAbierto}
        cerrar={() => setModalAbierto(false)}
        factura={facturaSeleccionada}
        onFacturaAnulada={cargarHistorial}
      />
    </div>
  );
}
