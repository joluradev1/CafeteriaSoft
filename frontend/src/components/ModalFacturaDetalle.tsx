import React, { useEffect, useState, useRef, useMemo } from "react";
import api from "../api";
import { AlertTriangle, CheckCircle, RefreshCw, XCircle, ShieldAlert, Lock, Eye, EyeOff, Printer, Coins, Edit3 } from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";
import { useAuth } from "../auth/AuthContext";
import { useReactToPrint } from "react-to-print";
import { TicketVenta, type FormatoTicket } from "./TicketVenta";

interface Props {
  abierto: boolean;
  cerrar: () => void;
  factura: { id: number; tipo: "VENTA" | "COMPRA"; numeroFactura?: string } | null;
  onFacturaAnulada?: () => void;
}

export function ModalFacturaDetalle({ abierto, cerrar, factura, onFacturaAnulada }: Props) {
  const { formatPrecio, monedaDefecto, tasaCOP, tasaVES, tasaBRL, monedasActivas, formatoTicket, monedaTicket } = useCurrency();
  const { auth } = useAuth();
  const userRoles = (auth?.roles || []).map((r) => String(r).toUpperCase());
  const userPermisos = (auth?.permisos || []).map((p) => String(p).toUpperCase());
  const esAdmin = userRoles.includes("ADMIN") || userPermisos.includes("ADMIN_CONFIG");

  const [formatoModal, setFormatoModal] = useState<FormatoTicket | null>(null);
  const formatoActual: FormatoTicket = formatoModal || formatoTicket || '80mm';

  const [detalles, setDetalles] = useState<any[]>([]);
  const [pagosFactura, setPagosFactura] = useState<any[]>([]);
  const [infoVenta, setInfoVenta] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [confirmandoAnulacion, setConfirmandoAnulacion] = useState(false);
  const [procesandoAnulacion, setProcesandoAnulacion] = useState(false);
  const [errorAnulacion, setErrorAnulacion] = useState<{ mensaje: string; insuficientes?: any[] } | null>(null);
  const [exitoAnulacion, setExitoAnulacion] = useState<string | null>(null);

  // Estados para corrección rápida de moneda en compras
  const [cambiandoMoneda, setCambiandoMoneda] = useState(false);
  const [nuevaMoneda, setNuevaMoneda] = useState<'VES' | 'USD' | 'COP'>('VES');
  const [nuevaTasa, setNuevaTasa] = useState<number>(tasaVES || 875.65);
  const [guardandoMoneda, setGuardandoMoneda] = useState(false);

  // Estados para autorización de administrador requerida a cajeros
  const [adminUsuario, setAdminUsuario] = useState<string>("");
  const [adminPassword, setAdminPassword] = useState<string>("");
  const [listaAdmins, setListaAdmins] = useState<{ id: number; usuario: string }[]>([]);
  const [cargandoAdmins, setCargandoAdmins] = useState<boolean>(false);
  const [mostrarClave, setMostrarClave] = useState<boolean>(false);

  useEffect(() => {
    if (abierto && factura) {
      cargarDetalles();
      setConfirmandoAnulacion(false);
      setCambiandoMoneda(false);
      setErrorAnulacion(null);
      setExitoAnulacion(null);
      setFormatoModal(null);
    } else {
      setDetalles([]);
      setPagosFactura([]);
      setInfoVenta(null);
      setCambiandoMoneda(false);
      setFormatoModal(null);
    }
  }, [abierto, factura]);

  const cargarDetalles = async () => {
    setLoading(true);
    try {
      const endpoint = factura?.tipo === "VENTA" 
        ? `/ventas/${factura.id}/detalle` 
        : `/compras/${factura.id}/detalle`;
      const res = await api.get(endpoint);
      if (Array.isArray(res.data)) {
        setDetalles(res.data);
        setPagosFactura([]);
        setInfoVenta(null);
      } else {
        setDetalles(res.data.items || []);
        setPagosFactura(res.data.pagos || []);
        setInfoVenta(res.data.venta || res.data.compra || null);
      }
    } catch (error) {
      console.error("Error cargando detalles", error);
    } finally {
      setLoading(false);
    }
  };

  const iniciarConfirmacion = async () => {
    setConfirmandoAnulacion(true);
    setErrorAnulacion(null);
    setAdminPassword("");

    if (factura?.tipo === "VENTA" && !esAdmin) {
      try {
        setCargandoAdmins(true);
        const res = await api.get('/auth/administradores');
        if (Array.isArray(res.data) && res.data.length > 0) {
          setListaAdmins(res.data);
          if (!adminUsuario) {
            setAdminUsuario(res.data[0].usuario);
          }
        }
      } catch (err) {
        console.warn("No se pudo cargar lista de administradores", err);
      } finally {
        setCargandoAdmins(false);
      }
    }
  };

  const handleAnular = async () => {
    if (!factura) return;

    if (factura.tipo === "VENTA" && !esAdmin && !adminPassword.trim()) {
      setErrorAnulacion({
        mensaje: "Debe ingresar la clave del administrador para autorizar la devolución.",
      });
      return;
    }

    setProcesandoAnulacion(true);
    setErrorAnulacion(null);
    setExitoAnulacion(null);

    try {
      const endpoint = factura.tipo === "COMPRA"
        ? `/compras/${factura.id}/anular`
        : `/ventas/${factura.id}/anular`;

      const payload = factura.tipo === "VENTA" && !esAdmin
        ? {
            adminUsuario: adminUsuario.trim() || undefined,
            adminPassword: adminPassword.trim(),
          }
        : {};

      const res = await api.put(endpoint, payload);
      setExitoAnulacion(res.data.mensaje || "Operación realizada correctamente.");
      setConfirmandoAnulacion(false);
      setAdminPassword("");
      if (onFacturaAnulada) onFacturaAnulada();
      setTimeout(() => {
        cerrar();
      }, 2000);
    } catch (error: any) {
      const respData = error.response?.data;
      setErrorAnulacion({
        mensaje: respData?.mensaje || "Ocurrió un error al intentar anular la factura.",
        insuficientes: respData?.insuficientes
      });
      // Si fue rechazo por clave de administrador o falta de autorización, dejamos abierto el panel
      if (respData?.requiereAutorizacionAdmin || error.response?.status === 401 || error.response?.status === 403) {
        setConfirmandoAnulacion(true);
      } else {
        setConfirmandoAnulacion(false);
      }
    } finally {
      setProcesandoAnulacion(false);
    }
  };

  const total = detalles.reduce((sum, item) => sum + Number(item.Subtotal || 0), 0);
  const esAnulada = Boolean(factura?.numeroFactura?.startsWith("ANULADA-"));

  const monedaCompra = useMemo(() => {
    let m = String(infoVenta?.Moneda || '').trim().toUpperCase();
    if (!m) {
      if (infoVenta?.TotalUSD && Number(infoVenta.TotalUSD) > 0 && total > Number(infoVenta.TotalUSD) * 2) {
        m = 'VES';
      } else {
        m = 'USD';
      }
    }
    return m;
  }, [infoVenta?.Moneda, infoVenta?.TotalUSD, total]);

  const tasaCompra = useMemo(() => {
    const t = Number(infoVenta?.TasaCambio);
    if (t > 1) return t;
    return tasaVES || 1;
  }, [infoVenta?.TasaCambio, tasaVES]);

  const simboloCompra = monedaCompra === 'VES' ? 'Bs.' : monedaCompra === 'COP' ? 'COP$' : '$';

  const handleGuardarCambioMoneda = async () => {
    if (!factura) return;
    setGuardandoMoneda(true);
    setErrorAnulacion(null);
    try {
      const res = await api.put(`/compras/${factura.id}/corregir-moneda`, {
        Moneda: nuevaMoneda,
        TasaCambio: Number(nuevaTasa) > 0 ? Number(nuevaTasa) : tasaCompra,
      });
      setExitoAnulacion(res.data.mensaje || "Moneda actualizada correctamente.");
      setCambiandoMoneda(false);
      await cargarDetalles();
      if (onFacturaAnulada) onFacturaAnulada();
    } catch (err: any) {
      setErrorAnulacion({ mensaje: err.response?.data?.mensaje || "Error al actualizar la moneda de la compra." });
    } finally {
      setGuardandoMoneda(false);
    }
  };

  const ticketPrintRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: ticketPrintRef,
    documentTitle: factura?.numeroFactura ? `Ticket_${factura.numeroFactura}` : 'Ticket_Venta',
    preserveAfterPrint: false,
  });

  const ventaParaTicket = useMemo(() => {
    if (!factura || factura.tipo !== "VENTA" || detalles.length === 0) return null;
    const vueltoUSD = pagosFactura
      .filter((p) => p.EsVuelto === 1 || p.EsVuelto === true)
      .reduce((acc, p) => acc + (Number(p.MontoUSD) || 0), 0);
    const cobrosUSD = pagosFactura
      .filter((p) => !(p.EsVuelto === 1 || p.EsVuelto === true))
      .reduce((acc, p) => acc + (Number(p.MontoUSD) || 0), 0);

    return {
      numeroFactura: infoVenta?.NumeroFactura || factura?.numeroFactura || `FAC-${factura?.id}`,
      fecha: infoVenta?.Fecha || new Date().toISOString(),
      items: detalles.map((d) => {
        const dPu = Number(d.PrecioUnitario || 0);
        const esLeg = (infoVenta?.TotalUSD === null || infoVenta?.TotalUSD === undefined) && dPu > 500;
        const puFinal = esLeg ? (dPu / (infoVenta?.TasaCOP || tasaCOP || 4000)) : dPu;
        const dCant = Number(d.Cantidad || 1);
        return {
          Nombre: d.ArticuloNombre || d.Nombre || 'PRODUCTO',
          Cantidad: dCant,
          subtotal: puFinal * dCant,
          PrecioUnitario: puFinal,
        };
      }),
      total: (() => {
        const tot = Number(infoVenta?.TotalUSD ?? infoVenta?.Total ?? total);
        return (infoVenta?.TotalUSD === null || infoVenta?.TotalUSD === undefined) && tot > 500
          ? (tot / (infoVenta?.TasaCOP || tasaCOP || 4000))
          : tot;
      })(),
      totalUSD: (() => {
        const tot = Number(infoVenta?.TotalUSD ?? infoVenta?.Total ?? total);
        return (infoVenta?.TotalUSD === null || infoVenta?.TotalUSD === undefined) && tot > 500
          ? (tot / (infoVenta?.TasaCOP || tasaCOP || 4000))
          : tot;
      })(),
      subtotalUSD: Number(infoVenta?.SubTotal || 0),
      descuentoUSD: Number(infoVenta?.DescuentoUSD || 0),
      descuentoPorcentaje: Number(infoVenta?.DescuentoPorcentaje || 0),
      tasas: {
        COP: Number(infoVenta?.TasaCOP || tasaCOP || 4000),
        VES: Number(infoVenta?.TasaVES || tasaVES || 820),
        BRL: Number(infoVenta?.TasaBRL || tasaBRL || 5.5),
      },
      pagos: pagosFactura.map((p) => ({
        formaPago: p.FormaPago,
        moneda: p.Moneda,
        monto: Number(p.Monto),
        esVuelto: Boolean(p.EsVuelto === 1 || p.EsVuelto === true),
      })),
      vueltoUSD,
      cobrosUSD,
      monedasActivas,
      monedaDefecto,
      monedaTicket,
      clienteNombre: infoVenta?.ClienteNombre || '',
      clienteCedula: infoVenta?.ClienteCedula || '',
      clienteDireccion: infoVenta?.ClienteDireccion || '',
      clienteTelefono: infoVenta?.ClienteTelefono || '',
      esReimpresion: true,
      esAnulada: Boolean(esAnulada),
      formato: formatoActual,
    };
  }, [factura, detalles, pagosFactura, infoVenta, total, tasaCOP, tasaVES, tasaBRL, monedasActivas, monedaDefecto, monedaTicket, esAnulada, formatoActual]);

  if (!abierto || !factura) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        
        {/* Encabezado */}
        <div className="bg-slate-50 p-6 border-b border-slate-200 flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-black text-slate-800">Detalle de {factura.tipo === "VENTA" ? "Venta" : "Compra"}</h2>
              {esAnulada && (
                <span className="px-3 py-1 bg-red-100 text-red-700 font-extrabold text-xs rounded-full uppercase tracking-wider flex items-center gap-1 border border-red-200">
                  <XCircle size={14} /> Anulada
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-slate-500 font-medium mt-1 text-sm">
              <span>ID Interno: {factura.id}</span>
              {factura.numeroFactura && (
                <>
                  <span>•</span>
                  <span className="font-mono font-bold text-slate-700">{factura.numeroFactura}</span>
                </>
              )}
              {factura.tipo === 'COMPRA' && infoVenta?.ProveedorNombre && (
                <>
                  <span>•</span>
                  <span className="font-semibold text-slate-700">Proveedor: {infoVenta.ProveedorNombre}</span>
                </>
              )}
              {factura.tipo === 'COMPRA' && (
                <>
                  <span>•</span>
                  <span className={`px-2 py-0.5 rounded border text-xs font-bold uppercase ${
                    monedaCompra === 'VES' 
                      ? 'bg-amber-50 text-amber-800 border-amber-200' 
                      : monedaCompra === 'COP'
                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}>
                    {monedaCompra === 'VES' ? '🇻🇪 Bolívares (VES)' : monedaCompra === 'COP' ? '🇨🇴 Pesos (COP)' : '🇺🇸 Dólares (USD)'}
                  </span>
                  {tasaCompra > 1 && (
                    <span className="font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-xs font-bold">
                      Tasa: {tasaCompra.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bs./$
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
          <button 
            onClick={cerrar}
            className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>

        {/* Banners de estado */}
        {exitoAnulacion && (
          <div className="bg-emerald-50 border-b border-emerald-200 p-4 px-6 flex items-center gap-3 text-emerald-800 text-sm font-bold animate-fadeIn">
            <CheckCircle className="text-emerald-600 shrink-0" size={20} />
            <span>{exitoAnulacion}</span>
          </div>
        )}

        {errorAnulacion && (
          <div className="bg-red-50 border-b border-red-200 p-4 px-6 text-red-800 text-sm animate-fadeIn space-y-2">
            <div className="flex items-center gap-3 font-bold">
              <AlertTriangle className="text-red-600 shrink-0" size={20} />
              <span>{errorAnulacion.mensaje}</span>
            </div>
            {errorAnulacion.insuficientes && errorAnulacion.insuficientes.length > 0 && (
              <div className="ml-8 text-xs bg-white/80 p-3 rounded-xl border border-red-200/80 space-y-1">
                <div className="font-bold text-red-900 mb-1">Detalle de existencias faltantes:</div>
                {errorAnulacion.insuficientes.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center text-slate-700">
                    <span>• <strong className="text-slate-900">[{item.codigo}] {item.nombre}</strong></span>
                    <span className="font-mono text-red-700">Requerido: <strong>{item.requerido}</strong> | Disponible: <strong className="text-red-600">{item.disponible}</strong></span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Panel para corrección de moneda en compras */}
        {cambiandoMoneda && (
          <div className="bg-indigo-50 border-b border-indigo-200 p-5 px-6 animate-fadeIn space-y-3">
            <div className="flex items-center gap-2 font-bold text-indigo-900 text-sm">
              <Coins className="text-indigo-600" size={18} />
              <span>Corregir Moneda de Factura de Compra #{factura.numeroFactura || factura.id}</span>
            </div>
            <p className="text-xs text-indigo-700">
              Si la factura física fue ingresada en Bolívares pero por error quedó guardada como Dólares (o viceversa), seleccione la moneda real y confirme la tasa de cambio aplicada:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Moneda Correcta</label>
                <select
                  value={nuevaMoneda}
                  onChange={(e) => setNuevaMoneda(e.target.value as any)}
                  className="w-full bg-white border border-indigo-300 rounded-lg p-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="VES">🇻🇪 Bolívares (VES / Bs.)</option>
                  <option value="USD">🇺🇸 Dólares (USD / $)</option>
                  <option value="COP">🇨🇴 Pesos Colombianos (COP)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Tasa de Cambio (Bs./$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={nuevaTasa}
                  onChange={(e) => setNuevaTasa(Number(e.target.value))}
                  className="w-full bg-white border border-indigo-300 rounded-lg p-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleGuardarCambioMoneda}
                disabled={guardandoMoneda}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
              >
                {guardandoMoneda ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle size={13} />}
                Guardar Corrección
              </button>
              <button
                type="button"
                onClick={() => setCambiandoMoneda(false)}
                disabled={guardandoMoneda}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Modal Confirmación de Anulación / Devolución */}
        {confirmandoAnulacion && (
          <div className={`p-5 px-6 animate-fadeIn border-b ${
            factura.tipo === "VENTA" && !esAdmin 
              ? "bg-rose-50/70 border-rose-200" 
              : "bg-amber-50 border-amber-200"
          }`}>
            <div className="flex items-start gap-3.5">
              {factura.tipo === "VENTA" && !esAdmin ? (
                <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl shrink-0 mt-0.5">
                  <ShieldAlert size={24} />
                </div>
              ) : (
                <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={24} />
              )}
              
              <div className="flex-1 space-y-3">
                <div>
                  <h4 className={`font-black text-base ${
                    factura.tipo === "VENTA" && !esAdmin ? "text-rose-900" : "text-amber-900"
                  }`}>
                    {factura.tipo === "COMPRA" 
                      ? "¿Confirmar anulación de compra?" 
                      : !esAdmin 
                        ? "Autorización de Administrador Requerida" 
                        : "¿Confirmar devolución de venta?"}
                  </h4>
                  <p className={`text-xs mt-1 leading-relaxed ${
                    factura.tipo === "VENTA" && !esAdmin ? "text-rose-800" : "text-amber-800"
                  }`}>
                    {factura.tipo === "COMPRA"
                      ? "Esta acción descontará del inventario la cantidad total comprada en esta factura. Se validará previamente que haya existencia suficiente para cada artículo."
                      : !esAdmin
                        ? "Los usuarios con perfil de cajero no pueden realizar devoluciones por sí mismos. Un administrador o supervisor debe autorizar esta acción ingresando su clave."
                        : "Esta acción devolverá los artículos al inventario restableciendo la cantidad vendida."}
                  </p>
                </div>

                {/* FORMULARIO DE AUTORIZACIÓN PARA CAJEROS */}
                {factura.tipo === "VENTA" && !esAdmin && (
                  <div className="bg-white/95 p-4 rounded-xl border border-rose-200 shadow-xs space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Usuario Administrador
                        </label>
                        {cargandoAdmins ? (
                          <div className="text-xs text-slate-400 py-2">Cargando administradores...</div>
                        ) : listaAdmins.length > 0 ? (
                          <select
                            value={adminUsuario}
                            onChange={(e) => setAdminUsuario(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-rose-500 outline-none"
                          >
                            {listaAdmins.map((adm) => (
                              <option key={adm.id} value={adm.usuario}>
                                {adm.usuario} (Admin)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={adminUsuario}
                            onChange={(e) => setAdminUsuario(e.target.value)}
                            placeholder="Usuario administrador (ej. admin)"
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-rose-500 outline-none"
                          />
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Clave del Administrador *
                        </label>
                        <div className="relative">
                          <input
                            type={mostrarClave ? "text" : "password"}
                            value={adminPassword}
                            onChange={(e) => setAdminPassword(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && adminPassword.trim() && !procesandoAnulacion) {
                                handleAnular();
                              }
                            }}
                            placeholder="Ingrese clave de administrador..."
                            autoFocus
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-3 pr-9 py-2 text-xs font-mono font-bold text-slate-800 focus:ring-2 focus:ring-rose-500 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setMostrarClave(!mostrarClave)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                          >
                            {mostrarClave ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    onClick={handleAnular}
                    disabled={procesandoAnulacion || (factura.tipo === "VENTA" && !esAdmin && !adminPassword.trim())}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {procesandoAnulacion ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" /> Verificando y procesando...
                      </>
                    ) : (
                      factura.tipo === "COMPRA" 
                        ? "Sí, Anular Compra" 
                        : !esAdmin 
                          ? "Autorizar y Procesar Devolución" 
                          : "Sí, Procesar Devolución"
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setConfirmandoAnulacion(false);
                      setAdminPassword("");
                    }}
                    disabled={procesandoAnulacion}
                    className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Contenido (Tabla) */}
        <div className="flex-1 overflow-y-auto p-6 bg-white">
          {loading ? (
            <div className="flex justify-center items-center py-12 text-slate-400 font-bold">
              Cargando detalles...
            </div>
          ) : (
            <>
              {(() => {
                const tasaVentaVES = Number(infoVenta?.TasaVES) || tasaVES || 1;
                const mostrarVESVenta = (monedaDefecto === 'USD' || monedaDefecto === 'COP' || monedaDefecto !== 'VES') && tasaVentaVES > 0;

                return (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    {factura.tipo === 'COMPRA' ? (
                      <div className="grid grid-cols-12 bg-slate-50 border-b border-slate-200 p-3 font-bold text-slate-600 text-[11px] uppercase tracking-wider">
                        <div className="col-span-2">Código</div>
                        <div className="col-span-4">Artículo</div>
                        <div className="col-span-2 text-center">Cant.</div>
                        <div className="col-span-2 text-right">Costo Unit. ({monedaCompra})</div>
                        <div className="col-span-2 text-right">Subtotal ({monedaCompra})</div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-12 bg-slate-50 border-b border-slate-200 p-3 font-bold text-slate-600 text-[11px] uppercase tracking-wider">
                        <div className="col-span-2">Código</div>
                        <div className="col-span-4">Artículo</div>
                        <div className="col-span-1 text-center">Cant.</div>
                        <div className="col-span-2 text-right">Precio ({monedaDefecto})</div>
                        <div className="col-span-3 text-right">Subtotal ({monedaDefecto})</div>
                      </div>
                    )}

                    <div className="flex flex-col">
                      {detalles.map((item, i) => {
                        const esCompra = factura.tipo === "COMPRA";
                        const cant = Number(item.Cantidad) || 1;
                        const pu = Number(item.PrecioUnitario) || 0;
                        const sub = Number(item.Subtotal || (pu * cant)) || 0;

                        // Conversiones en divisas (compras)
                        const puUSD = item.PrecioUnitarioUSD !== undefined
                          ? Number(item.PrecioUnitarioUSD)
                          : (monedaCompra === 'USD' ? pu : (tasaCompra > 0 ? pu / tasaCompra : pu));
                        const subUSD = item.SubtotalUSD !== undefined
                          ? Number(item.SubtotalUSD)
                          : (monedaCompra === 'USD' ? sub : (tasaCompra > 0 ? sub / tasaCompra : sub));
                        const puVES = item.PrecioUnitarioVES !== undefined
                          ? Number(item.PrecioUnitarioVES)
                          : (monedaCompra === 'VES' ? pu : (pu * tasaCompra));
                        const subVES = item.SubtotalVES !== undefined
                          ? Number(item.SubtotalVES)
                          : (monedaCompra === 'VES' ? sub : (sub * tasaCompra));

                        if (esCompra) {
                          return (
                            <div key={i} className="grid grid-cols-12 p-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 items-center">
                              <div className="col-span-2 text-xs font-bold text-slate-500 font-mono">{item.Codigo || 'S/C'}</div>
                              <div className="col-span-4 text-sm font-bold text-slate-800">{item.ArticuloNombre}</div>
                              <div className="col-span-2 text-center text-sm font-black text-slate-700">{cant}</div>
                              
                              {/* Costo Unitario */}
                              <div className="col-span-2 text-right">
                                <div className="text-xs font-black text-slate-800 font-mono">
                                  {simboloCompra} {pu.toLocaleString(monedaCompra === 'COP' ? 'es-CO' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                                {monedaCompra === 'VES' && (
                                  <div className="text-[10px] text-indigo-600 font-bold font-mono">
                                    ≈ ${puUSD.toFixed(2)} USD
                                  </div>
                                )}
                                {monedaCompra === 'COP' && (
                                  <div className="text-[10px] text-indigo-600 font-bold font-mono">
                                    ≈ ${puUSD.toFixed(2)} USD
                                  </div>
                                )}
                                {monedaCompra === 'USD' && tasaCompra > 1 && (
                                  <div className="text-[10px] text-slate-400 font-bold font-mono">
                                    ≈ Bs. {puVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                )}
                              </div>

                              {/* Subtotal */}
                              <div className="col-span-2 text-right">
                                <div className="text-sm font-black text-slate-800 font-mono">
                                  {simboloCompra} {sub.toLocaleString(monedaCompra === 'COP' ? 'es-CO' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                                {monedaCompra === 'VES' && (
                                  <div className="text-[11px] text-indigo-600 font-black font-mono">
                                    ≈ ${subUSD.toFixed(2)} USD
                                  </div>
                                )}
                                {monedaCompra === 'COP' && (
                                  <div className="text-[11px] text-indigo-600 font-black font-mono">
                                    ≈ ${subUSD.toFixed(2)} USD
                                  </div>
                                )}
                                {monedaCompra === 'USD' && tasaCompra > 1 && (
                                  <div className="text-[10px] text-slate-400 font-bold font-mono">
                                    ≈ Bs. {subVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        }

                        // Conversiones en divisas (ventas)
                        const esLegacyCOP = (infoVenta?.TotalUSD === null || infoVenta?.TotalUSD === undefined) && pu > 500;
                        const puNormalizadoUSD = esLegacyCOP ? (pu / (infoVenta?.TasaCOP || tasaCOP || 4000)) : pu;
                        const subNormalizadoUSD = esLegacyCOP ? (sub / (infoVenta?.TasaCOP || tasaCOP || 4000)) : sub;

                        const puVentaVES = puNormalizadoUSD * tasaVentaVES;
                        const subVentaVES = subNormalizadoUSD * tasaVentaVES;

                        return (
                          <div key={i} className="grid grid-cols-12 p-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 items-center">
                            <div className="col-span-2 text-xs font-bold text-slate-500 font-mono">{item.Codigo || 'S/C'}</div>
                            <div className="col-span-4 text-sm font-bold text-slate-800">{item.ArticuloNombre}</div>
                            <div className="col-span-1 text-center text-sm font-black text-slate-700">{cant}</div>
                            
                            {/* Precio Unitario */}
                            <div className="col-span-2 text-right">
                              <div className="text-xs font-black text-slate-800 font-mono">
                                {formatPrecio(puNormalizadoUSD)}
                              </div>
                              {mostrarVESVenta && (
                                <div className="text-[10px] text-slate-400 font-bold font-mono">
                                  ≈ Bs. {puVentaVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              )}
                            </div>

                            {/* Subtotal */}
                            <div className="col-span-3 text-right">
                              <div className="text-sm font-black text-slate-800 font-mono">
                                {formatPrecio(subNormalizadoUSD)}
                              </div>
                              {mostrarVESVenta && (
                                <div className="text-[11px] text-blue-600 font-bold font-mono">
                                  ≈ Bs. {subVentaVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {detalles.length === 0 && (
                        <div className="p-8 text-center text-slate-400 font-medium">No hay artículos en esta factura</div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* DESGLOSE DE COBROS Y VUELTOS (VENTAS) */}
              {pagosFactura.length > 0 && (
                <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-black text-slate-700 uppercase tracking-wider">
                      Cobros y Pagos Registrados
                    </span>
                    {infoVenta?.TasaVES && (
                      <span className="text-[10px] text-slate-500 font-mono">
                        Tasas venta: Bs {infoVenta.TasaVES} | COP {infoVenta.TasaCOP} | BRL {infoVenta.TasaBRL}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {pagosFactura.map((p, idx) => {
                      const esVuelto = p.EsVuelto === 1 || p.EsVuelto === true;
                      return (
                        <div
                          key={idx}
                          className={`p-2.5 rounded-lg border flex items-center justify-between ${
                            esVuelto
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                              : 'bg-white border-slate-200 text-slate-800'
                          }`}
                        >
                          <div>
                            <span className="text-[10px] font-extrabold uppercase block text-slate-500">
                              {esVuelto ? '🔄 Vuelto entregado' : (p.FormaPago || 'Pago')}
                            </span>
                            <span className="font-mono font-black text-sm">
                              {p.Moneda} {Number(p.Monto).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-600">
                            ≈ ${Number(p.MontoUSD).toFixed(2)} USD
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Pie (Total y Botón Acciones) */}
        <div className="bg-slate-50 p-6 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            {factura.tipo === "COMPRA" ? (
              (() => {
                const totalMonto = Number(infoVenta?.Total ?? total);
                const totalUSD = infoVenta?.TotalUSD 
                  ? Number(infoVenta.TotalUSD) 
                  : (monedaCompra === 'USD' ? totalMonto : (tasaCompra > 0 ? totalMonto / tasaCompra : totalMonto));
                const totalVES = monedaCompra === 'VES'
                  ? totalMonto
                  : (totalMonto * tasaCompra);

                return (
                  <div>
                    <div className="text-slate-500 font-bold uppercase tracking-widest text-xs flex items-center gap-2">
                      <span>Total Factura de Compra</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                        monedaCompra === 'VES' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {monedaCompra}
                      </span>
                    </div>
                    <div className="text-3xl font-black text-slate-800 font-mono mt-0.5">
                      {simboloCompra} {totalMonto.toLocaleString(monedaCompra === 'COP' ? 'es-CO' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    {monedaCompra === 'VES' && (
                      <div className="text-sm font-extrabold text-indigo-600 mt-1 font-mono flex items-center gap-2">
                        <span>≈ ${totalUSD.toFixed(2)} USD</span>
                        <span className="text-xs text-slate-400 font-medium font-sans">
                          (Tasa aplicada: {tasaCompra.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bs./$)
                        </span>
                      </div>
                    )}
                    {monedaCompra === 'COP' && (
                      <div className="text-sm font-extrabold text-indigo-600 mt-1 font-mono">
                        ≈ ${totalUSD.toFixed(2)} USD (Tasa: {tasaCompra})
                      </div>
                    )}
                    {monedaCompra === 'USD' && (
                      <div className="text-xs font-bold text-slate-500 mt-1">
                        ≈ Bs. {totalVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                        {infoVenta?.TasaBCV && Number(infoVenta?.TasaBCV) !== tasaCompra ? (
                          <span className="text-blue-600 font-mono">(Tasa Prov: {tasaCompra} | BCV: {Number(infoVenta.TasaBCV)})</span>
                        ) : (
                          <span>(Tasa: {tasaCompra} Bs.)</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (() => {
                const totalNormalizadoUSD = (() => {
                  const tot = Number(infoVenta?.TotalUSD ?? total);
                  return (infoVenta?.TotalUSD === null || infoVenta?.TotalUSD === undefined) && tot > 500
                    ? (tot / (infoVenta?.TasaCOP || tasaCOP || 4000))
                    : tot;
                })();

                const descUSD = Number(infoVenta?.DescuentoUSD || 0);
                const descPorc = Number(infoVenta?.DescuentoPorcentaje || 0);
                const subUSD = Number(infoVenta?.SubTotal || (totalNormalizadoUSD + descUSD));

                return (
                  <div>
                    {descUSD > 0 && (
                      <div className="mb-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                        <div className="flex justify-between items-center text-xs gap-4">
                          <span className="font-bold text-slate-500 uppercase">Subtotal Bruto:</span>
                          <span className="font-mono font-bold text-slate-700">{formatPrecio(subUSD)}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs gap-4">
                          <span className="font-bold text-amber-700 uppercase flex items-center gap-1">
                            🏷️ Descuento Especial ({descPorc}%):
                          </span>
                          <span className="font-mono font-black text-rose-600">-{formatPrecio(descUSD)}</span>
                        </div>
                        {infoVenta?.AdminAutorizoUsuario && (
                          <div className="text-[10px] text-amber-800 font-semibold pt-0.5 border-t border-amber-200/60">
                            Autorizado por: <strong>{infoVenta.AdminAutorizoUsuario}</strong> {infoVenta.AdminAutorizoNombre ? `(${infoVenta.AdminAutorizoNombre})` : ''}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="text-slate-500 font-bold uppercase tracking-widest text-xs flex items-center gap-2">
                      <span>Total Factura ({monedaDefecto})</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                        monedaDefecto === 'VES' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                      }`}>
                        {monedaDefecto}
                      </span>
                    </div>
                    <div className="text-3xl font-black text-slate-800 font-mono mt-0.5">{formatPrecio(totalNormalizadoUSD)}</div>
                    {(() => {
                      const tasaVentaVES = Number(infoVenta?.TasaVES) || tasaVES || 1;
                      const mostrarVESVenta = (monedaDefecto === 'USD' || monedaDefecto === 'COP' || monedaDefecto !== 'VES') && tasaVentaVES > 0;
                      if (!mostrarVESVenta) return null;
                      return (
                        <div className="text-sm font-extrabold text-blue-600 mt-1 font-mono flex items-center gap-2">
                          <span>≈ Bs. {(totalNormalizadoUSD * tasaVentaVES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          <span className="text-xs text-slate-400 font-medium font-sans">
                            (Tasa: {tasaVentaVES.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bs./$)
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                );
            })()}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 w-full sm:w-auto">
            {factura.tipo === "COMPRA" && !esAnulada && !confirmandoAnulacion && !cambiandoMoneda && (
              <button
                type="button"
                onClick={() => {
                  setNuevaMoneda(monedaCompra as any);
                  setNuevaTasa(tasaCompra);
                  setCambiandoMoneda(true);
                }}
                className="px-3.5 py-2.5 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="Cambiar o corregir la moneda registrada en esta factura"
              >
                <Edit3 size={15} />
                Corregir Moneda (Bs. / $)
              </button>
            )}

            {factura.tipo === "VENTA" && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Selector rápido de formato 80mm / 58mm */}
                <div className="flex items-center bg-slate-200/90 p-1 rounded-xl text-xs font-bold border border-slate-300">
                  <button
                    type="button"
                    onClick={() => setFormatoModal('80mm')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                      formatoActual === '80mm'
                        ? 'bg-white text-indigo-700 shadow-xs font-black'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Formato de ticket estándar 80mm"
                  >
                    80 mm
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatoModal('58mm')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                      formatoActual === '58mm'
                        ? 'bg-white text-indigo-700 shadow-xs font-black'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Formato de ticket compacto 58mm"
                  >
                    58 mm
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handlePrint()}
                  disabled={loading || detalles.length === 0}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
                  title={`Reimprimir ticket en formato ${formatoActual}`}
                >
                  <Printer size={16} />
                  Reimprimir Ticket ({formatoActual})
                </button>
              </div>
            )}

            {!esAnulada && !confirmandoAnulacion && (
              <button
                onClick={iniciarConfirmacion}
                className="w-full sm:w-auto px-5 py-2.5 bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
              >
                <XCircle size={16} />
                {factura.tipo === "COMPRA" ? "Anular Factura de Compra" : "Devolución de Factura de Venta"}
              </button>
            )}
          </div>
        </div>

        {/* Contenedor oculto para la impresión del Ticket de Venta */}
        <div style={{ display: 'none' }}>
          <div ref={ticketPrintRef} style={{ margin: 0, padding: 0 }}>
            {ventaParaTicket && <TicketVenta venta={ventaParaTicket} />}
          </div>
        </div>

      </div>
    </div>
  );
}

