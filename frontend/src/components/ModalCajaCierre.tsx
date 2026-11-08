import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useReactToPrint } from 'react-to-print';
import api from '../api';
import { NumericInput } from './NumericInput';
import { useCurrency } from '../context/CurrencyContext';
import { useEmpresa } from '../context/EmpresaContext';
import {
  Wallet,
  X,
  Printer,
  RotateCcw,
  Plus,
  Trash2,
  Lock,
  Info,
  CheckCircle2,
  LogOut
} from 'lucide-react';

interface Props {
  abierto: boolean;
  sesionCajaId: number | null;
  onCierreExitoso: () => void;
  onClose: () => void;
}

export interface DetalleCierreItem {
  formaPago: string;
  moneda: string;
  montoDeclarado: number;
  montoSistema: number;
  diferencia: number;
  montoUSD: number;
}

interface LineaFormulario {
  key: string;
  formaPago: string;
  moneda: string;
  montoSistema: number;
  montoDeclarado: number | string;
}

const FORMAS_CONFIG: Record<string, { label: string; moneda: string; icon: string }> = {
  EFECTIVO_USD: { label: 'Efectivo Dólares ($)', moneda: 'USD', icon: '💵' },
  EFECTIVO_BS: { label: 'Efectivo Bolívares (Bs)', moneda: 'VES', icon: '🇻🇪' },
  TARJETA_DEBITO: { label: 'Punto de Venta / Débito', moneda: 'VES', icon: '💳' },
  PAGO_MOVIL: { label: 'Pago Móvil', moneda: 'VES', icon: '📱' },
  TRANSFERENCIA: { label: 'Transferencia Bancaria', moneda: 'VES', icon: '🏦' },
  BIOPAGO: { label: 'BioPago', moneda: 'VES', icon: '👆' },
  TARJETA_CREDITO: { label: 'Tarjeta de Crédito', moneda: 'VES', icon: '💳' },
  ZELLE: { label: 'Zelle', moneda: 'USD', icon: '⚡' },
  BINANCE: { label: 'Binance Pay', moneda: 'USD', icon: '🟡' },
  CASHEA: { label: 'Cashea', moneda: 'USD', icon: '🛒' },
  EFECTIVO_COP: { label: 'Efectivo Pesos (COP)', moneda: 'COP', icon: '🇨🇴' },
  NEKI: { label: 'Nequi', moneda: 'COP', icon: '🟣' },
  PIX: { label: 'PIX', moneda: 'BRL', icon: '🇧🇷' },
};

const FORMAS_DISPONIBLES = [
  'EFECTIVO_USD',
  'EFECTIVO_BS',
  'TARJETA_DEBITO',
  'PAGO_MOVIL',
  'TRANSFERENCIA',
  'BIOPAGO',
  'TARJETA_CREDITO',
  'ZELLE',
  'BINANCE',
  'CASHEA',
  'EFECTIVO_COP',
  'NEKI',
  'PIX',
];

function getMonedaSimbolo(moneda: string): string {
  switch (moneda) {
    case 'USD':
      return '$';
    case 'VES':
      return 'Bs';
    case 'COP':
      return 'COP $';
    case 'BRL':
      return 'R$';
    default:
      return moneda;
  }
}

export const ModalCajaCierre: React.FC<Props> = ({
  abierto,
  sesionCajaId,
  onCierreExitoso,
  onClose,
}) => {
  const { tasaVES, tasaCOP, tasaBRL, formatoTicket } = useCurrency();
  const { empresa } = useEmpresa();
  const es58 = formatoTicket === '58mm';
  const containerWidth = es58 ? '45mm' : '65mm';
  const fontSizeBase = es58 ? '8.5px' : '10.5px';
  const fontTitle = es58 ? '11.5px' : '13.5px';
  const fontTable = es58 ? '8px' : '10px';
  const fontSub = es58 ? '7.5px' : '8.5px';

  const [loadingDatos, setLoadingDatos] = useState(false);
  const [loadingCierre, setLoadingCierre] = useState(false);
  const [cierreCompletado, setCierreCompletado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sesionInfo, setSesionInfo] = useState<any>(null);
  const [lineas, setLineas] = useState<LineaFormulario[]>([]);
  const [formaSeleccionadaParaAgregar, setFormaSeleccionadaParaAgregar] = useState('');

  // Para el ticket de declaración impreso (sin revelar datos del sistema)
  const [ticketData, setTicketData] = useState<{
    sesion: any;
    detalle: DetalleCierreItem[];
    totalUSDDeclarado: number;
  } | null>(null);

  const ticketRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: ticketRef,
    documentTitle: `Declaracion_Caja_Turno_${sesionCajaId || 'Turno'}`,
    onAfterPrint: () => {
      onCierreExitoso();
    },
  });

  // Tasas helper para calcular USD declarado
  const convertirAUSD = (monto: number, moneda: string): number => {
    if (!Number.isFinite(monto) || monto === 0) return 0;
    if (moneda === 'USD') return monto;
    if (moneda === 'VES') return tasaVES > 0 ? monto / tasaVES : 0;
    if (moneda === 'COP') return tasaCOP > 0 ? monto / tasaCOP : 0;
    if (moneda === 'BRL') return tasaBRL > 0 ? monto / tasaBRL : 0;
    return 0;
  };

  // Cargar formas de pago de la sesión al abrir
  useEffect(() => {
    if (!abierto) {
      setCierreCompletado(false);
      return;
    }
    setCierreCompletado(false);
    if (!sesionCajaId) return;

    let cancelado = false;
    const cargar = async () => {
      setLoadingDatos(true);
      setError(null);
      try {
        const res = await api.get(`/ventas/cuadre-caja?sesionCajaId=${sesionCajaId}`);
        if (cancelado) return;

        const { netoPorForma, sesion, resumen } = res.data;
        setSesionInfo(sesion || null);

        // Guardamos internamente los montos del sistema para enviarlos al guardar,
        // pero NUNCA se muestran al cajero en pantalla ni en el ticket de entrega.
        const montosSistemaMap = new Map<string, { moneda: string; monto: number }>();
        if (Array.isArray(netoPorForma) && netoPorForma.length > 0) {
          netoPorForma.forEach((n: any) => {
            montosSistemaMap.set(n.formaPago, {
              moneda: n.moneda,
              monto: Number(n.montoNeto) || 0,
            });
          });
        } else if (Array.isArray(resumen)) {
          resumen.forEach((r: any) => {
            const m = montosSistemaMap.get(r.FormaPago) || {
              moneda: r.Moneda,
              monto: 0,
            };
            const montoRow = parseFloat(r.TotalMontoMoneda) || 0;
            if (r.EsVuelto) {
              m.monto -= montoRow;
            } else {
              m.monto += montoRow;
            }
            montosSistemaMap.set(r.FormaPago, m);
          });
        }

        // Formas principales que siempre deben mostrarse para arqueo manual
        const formasRequeridas = ['EFECTIVO_USD', 'EFECTIVO_BS', 'TARJETA_DEBITO', 'PAGO_MOVIL'];
        const formasKeys = new Set<string>();

        // Incluir las que tuvieron movimientos en la sesión
        montosSistemaMap.forEach((_, f) => formasKeys.add(f));
        // Asegurar que las formas base estén presentes
        formasRequeridas.forEach((f) => formasKeys.add(f));

        const nuevasLineas: LineaFormulario[] = Array.from(formasKeys).map((f) => {
          const cfg = FORMAS_CONFIG[f] || {
            label: f,
            moneda: 'USD',
            icon: '💵',
          };
          const sist = montosSistemaMap.get(f);
          const montoSistema = sist ? Number(sist.monto.toFixed(4)) : 0;
          const moneda = sist?.moneda || cfg.moneda;

          return {
            key: `${f}_${moneda}`,
            formaPago: f,
            moneda,
            montoSistema, // Guardado internamente para auditoría
            montoDeclarado: '', // El cajero ingresa manualmente
          };
        });

        // Orden de presentación visual
        nuevasLineas.sort((a, b) => {
          const orden: Record<string, number> = {
            EFECTIVO_USD: 1,
            EFECTIVO_BS: 2,
            TARJETA_DEBITO: 3,
            PAGO_MOVIL: 4,
            TRANSFERENCIA: 5,
            BIOPAGO: 6,
            ZELLE: 7,
          };
          const oA = orden[a.formaPago] || 99;
          const oB = orden[b.formaPago] || 99;
          return oA - oB;
        });

        setLineas(nuevasLineas);
      } catch (err: any) {
        if (cancelado) return;
        setError(err.response?.data?.mensaje || err.message || 'Error al obtener datos del turno');
      } finally {
        if (!cancelado) setLoadingDatos(false);
      }
    };

    cargar();
    return () => {
      cancelado = true;
    };
  }, [abierto, sesionCajaId]);

  // Actualizar monto declarado por el cajero
  const handleActualizarMonto = (index: number, val: string | number) => {
    setLineas((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], montoDeclarado: val };
      return copy;
    });
  };

  // Limpiar todos los montos declarados
  const handleLimpiarTodo = () => {
    setLineas((prev) =>
      prev.map((l) => ({
        ...l,
        montoDeclarado: '',
      }))
    );
  };

  // Agregar otra forma de pago
  const handleAgregarForma = () => {
    if (!formaSeleccionadaParaAgregar) return;
    const yaExiste = lineas.some((l) => l.formaPago === formaSeleccionadaParaAgregar);
    if (yaExiste) {
      alert('Esa forma de pago ya está en la lista.');
      return;
    }

    const cfg = FORMAS_CONFIG[formaSeleccionadaParaAgregar] || {
      label: formaSeleccionadaParaAgregar,
      moneda: 'USD',
      icon: '💵',
    };

    setLineas((prev) => [
      ...prev,
      {
        key: `${formaSeleccionadaParaAgregar}_${cfg.moneda}`,
        formaPago: formaSeleccionadaParaAgregar,
        moneda: cfg.moneda,
        montoSistema: 0,
        montoDeclarado: '',
      },
    ]);
    setFormaSeleccionadaParaAgregar('');
  };

  // Eliminar una forma añadida manualmente
  const handleEliminarLinea = (index: number) => {
    setLineas((prev) => prev.filter((_, i) => i !== index));
  };

  // Total Declarado en USD
  const totalUSDDeclarado = useMemo(() => {
    let sum = 0;
    lineas.forEach((l) => {
      const decl = typeof l.montoDeclarado === 'number' ? l.montoDeclarado : parseFloat(String(l.montoDeclarado).replace(',', '.')) || 0;
      sum += convertirAUSD(decl, l.moneda);
    });
    return Number(sum.toFixed(2));
  }, [lineas, tasaVES, tasaCOP, tasaBRL]);

  // Confirmar y Procesar Cierre
  const handleCierre = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingCierre(true);
    setError(null);

    try {
      // Construir desglose declarado con su cálculo interno de diferencia
      const detalleFinal: DetalleCierreItem[] = lineas.map((l) => {
        const decl = typeof l.montoDeclarado === 'number' ? l.montoDeclarado : parseFloat(String(l.montoDeclarado).replace(',', '.')) || 0;
        const sist = l.montoSistema || 0;
        const dif = Number((decl - sist).toFixed(4));
        const montoUSD = Number(convertirAUSD(decl, l.moneda).toFixed(4));

        return {
          formaPago: l.formaPago,
          moneda: l.moneda,
          montoDeclarado: Number(decl.toFixed(4)),
          montoSistema: Number(sist.toFixed(4)),
          diferencia: dif,
          montoUSD,
        };
      });

      // Guardar en el backend: el backend almacena todo para la validación del supervisor
      await api.post('/cajas/cerrar', {
        montoFinal: totalUSDDeclarado,
        detalleCierre: detalleFinal,
      });

      // Preparar ticket de entrega física (solo montos declarados, blind close)
      setTicketData({
        sesion: sesionInfo,
        detalle: detalleFinal,
        totalUSDDeclarado,
      });
      setCierreCompletado(true);
      setLoadingCierre(false);

      // Imprimir comprobante de entrega
      setTimeout(() => {
        handlePrint();
      }, 400);
    } catch (err: any) {
      setError(err.response?.data?.mensaje || err.message || 'Error al procesar el cierre de caja');
      setLoadingCierre(false);
    }
  };

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* HEADER */}
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 px-6 py-5 text-white flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner">
              <Wallet size={24} />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight">Cierre de Turno — Arqueo de Caja</h2>
              <p className="text-red-100 text-xs flex items-center gap-1.5 mt-0.5">
                <Lock size={12} />
                <span>Declaración física de valores recibidos (Arqueo ciego)</span>
              </p>
            </div>
          </div>
          <button
            onClick={cierreCompletado ? onCierreExitoso : onClose}
            disabled={loadingCierre}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-white disabled:opacity-50 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {cierreCompletado ? (
          <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <CheckCircle2 size={36} />
            </div>
            <div>
              <h3 className="text-2xl font-black text-slate-800 tracking-tight">¡Turno Cerrado Correctamente!</h3>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mt-1.5 leading-relaxed">
                Se ha registrado la declaración física y el reporte de cuadre fue enviado a gerencia. Se ha enviado la orden de impresión del comprobante de entrega.
              </p>
            </div>
            <div className="pt-3 flex flex-col sm:flex-row gap-3 w-full max-w-sm">
              <button
                type="button"
                onClick={() => handlePrint()}
                className="flex-1 py-3.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Printer size={16} />
                <span>Reimprimir Comprobante</span>
              </button>
              <button
                type="button"
                onClick={() => onCierreExitoso()}
                className="flex-1 py-3.5 px-4 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white font-black rounded-2xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-red-500/25 transition-all cursor-pointer"
              >
                <LogOut size={16} />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* ERROR BANNER */}
            {error && (
              <div className="mx-6 mt-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold flex items-center gap-2">
                <span>{error}</span>
              </div>
            )}

            {/* BARRA DE ACCIÓN: LIMPIAR Y AGREGAR OTRA FORMA */}
            <div className="px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 text-xs">
              <button
                type="button"
                onClick={handleLimpiarTodo}
                disabled={loadingDatos || loadingCierre}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl transition-colors active:scale-95 disabled:opacity-50"
              >
                <RotateCcw size={13} />
                <span>Limpiar campos</span>
              </button>

          {/* Selector para agregar otra forma de pago */}
          <div className="flex items-center gap-2">
            <select
              value={formaSeleccionadaParaAgregar}
              onChange={(e) => setFormaSeleccionadaParaAgregar(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-red-500"
            >
              <option value="">+ Agregar otra forma de pago</option>
              {FORMAS_DISPONIBLES.filter((f) => !lineas.some((l) => l.formaPago === f)).map((f) => (
                <option key={f} value={f}>
                  {FORMAS_CONFIG[f]?.label || f}
                </option>
              ))}
            </select>
            {formaSeleccionadaParaAgregar && (
              <button
                type="button"
                onClick={handleAgregarForma}
                className="p-1.5 bg-red-600 text-white rounded-xl hover:bg-red-700 font-bold"
              >
                <Plus size={14} />
              </button>
            )}
          </div>
        </div>

        {/* INSTRUCCIÓN DE SEGURIDAD */}
        <div className="px-6 py-2.5 bg-amber-50/80 border-b border-amber-200/60 flex items-center gap-2 text-xs text-amber-900">
          <Info size={15} className="text-amber-700 shrink-0" />
          <span>
            Ingrese el conteo físico exacto de cada forma de pago. La verificación contra el sistema será realizada posteriormente por el supervisor.
          </span>
        </div>

        {/* FORMULARIO DE DESGLOSE */}
        <form onSubmit={handleCierre} className="flex-1 overflow-y-auto px-6 py-4 flex flex-col justify-between">
          <div className="space-y-3">
            {loadingDatos ? (
              <div className="p-12 text-center text-slate-400 font-medium text-xs">
                Cargando formulario de arqueo...
              </div>
            ) : lineas.length === 0 ? (
              <div className="p-12 text-center text-slate-400 font-medium text-xs">
                No hay formas de pago configuradas. Agregue una desde el selector superior.
              </div>
            ) : (
              <div className="border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">Forma de Pago</th>
                      <th className="py-3 px-4 text-center w-48">Monto Físico / Recibido</th>
                      <th className="py-3 px-4 text-right text-slate-400">USD Eq.</th>
                      <th className="py-3 px-2 text-center w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {lineas.map((linea, idx) => {
                      const cfg = FORMAS_CONFIG[linea.formaPago] || {
                        label: linea.formaPago,
                        moneda: linea.moneda,
                        icon: '💵',
                      };
                      const simb = getMonedaSimbolo(linea.moneda);
                      const declNum =
                        typeof linea.montoDeclarado === 'number'
                          ? linea.montoDeclarado
                          : parseFloat(String(linea.montoDeclarado).replace(',', '.')) || 0;
                      const usdEq = convertirAUSD(declNum, linea.moneda);

                      return (
                        <tr key={linea.key} className="hover:bg-slate-50/60 transition-colors">
                          {/* Forma de pago y moneda */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <span className="text-xl">{cfg.icon}</span>
                              <div>
                                <p className="font-extrabold text-slate-800 text-sm leading-tight">
                                  {cfg.label}
                                </p>
                                <span className="text-[10px] font-mono font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                                  Moneda: {linea.moneda}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Input Monto Físico Recibido */}
                          <td className="py-2.5 px-4">
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400 select-none">
                                {simb}
                              </span>
                              <NumericInput
                                min="0"
                                step="0.01"
                                className="w-full text-right font-mono font-black text-base bg-white border border-slate-300 rounded-xl pl-8 pr-3 py-2 outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-slate-800 shadow-inner"
                                placeholder="0.00"
                                value={linea.montoDeclarado}
                                onChange={(e) => handleActualizarMonto(idx, e.target.value)}
                              />
                            </div>
                          </td>

                          {/* Equivalente en USD */}
                          <td className="py-3 px-4 text-right font-mono text-xs font-bold text-slate-500">
                            ${usdEq.toFixed(2)}
                          </td>

                          {/* Quitar fila si no es base */}
                          <td className="py-3 px-2 text-center">
                            {!['EFECTIVO_USD', 'EFECTIVO_BS', 'TARJETA_DEBITO', 'PAGO_MOVIL'].includes(linea.formaPago) && (
                              <button
                                type="button"
                                onClick={() => handleEliminarLinea(idx)}
                                className="text-slate-300 hover:text-rose-500 p-1 transition-colors"
                                title="Quitar de la lista"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* RESUMEN DE ENTREGA Y BOTONES */}
          <div className="mt-5 pt-4 border-t border-slate-200">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 flex items-center justify-between mb-4">
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Total General Declarado
                </span>
                <span className="text-2xl font-black font-mono text-slate-800">
                  ${totalUSDDeclarado.toFixed(2)} <span className="text-xs text-slate-400 font-sans font-bold">USD Eq.</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-400 max-w-xs text-right">
                Al confirmar se emitirá el comprobante de entrega física firmado para revisión del supervisor.
              </p>
            </div>

            {/* BOTONES DE ACCIÓN */}
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={loadingCierre}
                className="px-5 py-3 rounded-2xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all active:scale-95 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loadingCierre || loadingDatos}
                className="px-6 py-3 rounded-2xl text-xs font-black text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 shadow-lg shadow-red-500/25 transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50"
              >
                <Printer size={16} />
                <span>{loadingCierre ? 'Guardando e imprimiendo...' : 'CONFIRMAR Y ENTREGAR CAJA'}</span>
              </button>
            </div>
          </div>
        </form>
        </>
        )}
      </div>

      {/* COMPONENTE OCULTO PARA IMPRIMIR COMPROBANTE DE ENTREGA FÍSICA (ARQUEO CIEGO) */}
      <div style={{ display: 'none' }}>
        <div
          ref={ticketRef}
          style={{
            padding: es58 ? '2mm 1.5mm' : '3mm 2mm',
            width: containerWidth,
            maxWidth: containerWidth,
            boxSizing: 'border-box',
            fontFamily: "'Courier New', Courier, monospace",
            fontSize: fontSizeBase,
            lineHeight: es58 ? 1.15 : 1.22,
            color: '#000',
            backgroundColor: '#fff',
            margin: '0 auto',
          }}
        >
          <style>
            {`
              @media print {
                @page { 
                  size: ${es58 ? '58mm' : '80mm'} auto; 
                  margin: 0; 
                }
                body, html { 
                  margin: 0 !important; 
                  padding: 0 !important; 
                }
              }
            `}
          </style>
          {ticketData && (
            <div>
              {/* Encabezado */}
              <div style={{ textAlign: 'center', marginBottom: es58 ? '4px' : '6px' }}>
                <h3 style={{ margin: '0 0 2px 0', fontSize: fontTitle, fontWeight: 'bold', textTransform: 'uppercase' }}>
                  {empresa?.Nombre || 'SISTEMA DE VENTAS'}
                </h3>
                {empresa?.Rif && (
                  <p style={{ margin: 0, fontSize: fontSub }}>RIF: {empresa.Rif}</p>
                )}
                <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>
                <h4 style={{ margin: '2px 0', fontSize: fontSizeBase, fontWeight: 'bold' }}>
                  DECLARACIÓN DE CIERRE DE CAJA
                </h4>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>
                  Turno ID: #{sesionCajaId}
                </p>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>
                  Fecha: {new Date().toLocaleString()}
                </p>
                {ticketData.sesion?.Usuario && (
                  <p style={{ margin: '1px 0', fontSize: fontSub }}>
                    Cajero: {ticketData.sesion.Usuario}
                  </p>
                )}
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

              {/* Tabla de montos declarados por el cajero */}
              <p style={{ margin: '2px 0', fontWeight: 'bold', fontSize: fontSub }}>
                VALORES DECLARADOS:
              </p>
              <table style={{ width: '100%', fontSize: fontTable, borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #000' }}>
                    <th style={{ textAlign: 'left', paddingBottom: '2px', width: '50%' }}>Forma de Pago</th>
                    <th style={{ textAlign: 'center', paddingBottom: '2px', width: '18%' }}>Mon</th>
                    <th style={{ textAlign: 'right', paddingBottom: '2px', width: '32%' }}>Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {ticketData.detalle
                    ?.filter((d: DetalleCierreItem) => d.montoDeclarado > 0)
                    .map((d: DetalleCierreItem, idx: number) => {
                      const cfg = FORMAS_CONFIG[d.formaPago] || { label: d.formaPago };
                      const nombreForma = cfg.label.replace(/ \(.+\)/, '');
                      return (
                        <tr key={idx}>
                          <td style={{ paddingTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {nombreForma}
                          </td>
                          <td style={{ textAlign: 'center', paddingTop: '3px' }}>
                            {d.moneda}
                          </td>
                          <td style={{ textAlign: 'right', paddingTop: '3px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                            {d.montoDeclarado.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              <div style={{ borderTop: '1px dashed #000', margin: '6px 0' }}></div>

              {/* Total Declarado USD */}
              <div style={{ fontSize: fontSizeBase, display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
                <span>TOTAL DECLARADO:</span>
                <span>${ticketData.totalUSDDeclarado.toFixed(2)} USD</span>
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '14px 0 4px 0' }}></div>

              {/* Firmas */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: es58 ? '16px' : '22px',
                  textAlign: 'center',
                  fontSize: fontSub,
                }}
              >
                <div style={{ flex: 1, paddingRight: '1mm' }}>
                  <p style={{ margin: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}>_____________</p>
                  <p style={{ margin: '2px 0 0 0', fontWeight: 'bold' }}>Firma Cajero</p>
                  <p style={{ margin: 0, fontSize: es58 ? '7px' : '8px', color: '#444' }}>(Entrega Conforme)</p>
                </div>
                <div style={{ flex: 1, paddingLeft: '1mm' }}>
                  <p style={{ margin: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}>_____________</p>
                  <p style={{ margin: '2px 0 0 0', fontWeight: 'bold' }}>Firma Supervisor</p>
                  <p style={{ margin: 0, fontSize: es58 ? '7px' : '8px', color: '#444' }}>(Recibe Auditoría)</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
