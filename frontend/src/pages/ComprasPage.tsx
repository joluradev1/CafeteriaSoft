import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { Truck, Plus, Save, Trash2, Coins, CheckCircle, AlertCircle, User, Calendar, ChevronRight, Pencil, FileClock, BookmarkCheck, RotateCcw } from 'lucide-react';
import { ModalArticulo } from '../components/ModalArticulo';
import { ModalFacturasPendientes } from '../components/ModalFacturasPendientes';
import { useCurrency } from '../context/CurrencyContext';
import { NumericInput } from '../components/NumericInput';
import { useCustomDialog } from '../context/CustomDialogContext';

const ComprasPage = () => {
    const { toast, showConfirm } = useCustomDialog();
    const { tasaCOP, tasaVES, monedaDefecto } = useCurrency();
    const [isModalOpen, setIsModalOpen] = useState(false);

    const inicializadoMonedaRef = React.useRef(false);

    // Moneda activa para la factura que se está cargando (por defecto toma monedaDefecto del sistema o VES)
    const [monedaFactura, setMonedaFactura] = useState<'USD' | 'VES' | 'COP'>((monedaDefecto as any) || 'VES');

    const obtenerTasaDefectoPorMoneda = (moneda: string) => {
        if (moneda === 'COP') return tasaCOP > 0 ? tasaCOP : 4000;
        return tasaVES > 0 ? tasaVES : 1;
    };

    const normalizarTasaParaMoneda = (moneda: string, tasaCandidata: number) => {
        const t = Number(tasaCandidata) || 0;
        if (moneda === 'COP') {
            if (t < 1000) return tasaCOP > 0 ? tasaCOP : 4000;
            return t;
        }
        if (moneda === 'VES') {
            if (tasaCOP >= 2000 && Math.abs(t - tasaCOP) < 1 && tasaVES > 0 && tasaVES < 2000) {
                return tasaVES;
            }
            return t > 0 ? t : (tasaVES > 0 ? tasaVES : 1);
        }
        return t > 0 ? t : (tasaVES > 0 ? tasaVES : 1);
    };

    const [cabecera, setCabecera] = useState({
        ProveedorId: 1,
        AlmacenId: 4,
        FechaFactura: new Date().toISOString().split('T')[0],
        NumeroFactura: '',
        NumeroControl: '',
        TasaCambio: obtenerTasaDefectoPorMoneda((monedaDefecto as any) || 'VES'),
        TasaBCV: tasaVES > 0 ? tasaVES : 1,
    });

    // Sincronizar tasa de cambio según la moneda de la factura
    useEffect(() => {
        if (monedaFactura === 'VES' && tasaVES > 0) {
            setCabecera((prev) => ({ ...prev, TasaCambio: tasaVES, TasaBCV: tasaVES }));
        } else if (monedaFactura === 'COP' && tasaCOP > 0) {
            setCabecera((prev) => ({ ...prev, TasaCambio: tasaCOP, TasaBCV: tasaVES || 1 }));
        } else if (monedaFactura === 'USD') {
            // Si la factura es en USD: TasaCambio es la tasa del proveedor y TasaBCV es la tasa oficial de venta
            setCabecera((prev) => ({
                ...prev,
                TasaCambio: prev.TasaCambio > 1 ? prev.TasaCambio : (tasaVES > 0 ? tasaVES : 1),
                TasaBCV: prev.TasaBCV > 1 ? prev.TasaBCV : (tasaVES > 0 ? tasaVES : 1),
            }));
        }
    }, [monedaFactura, tasaCOP, tasaVES]);

    // Inicializar la moneda una sola vez con monedaDefecto si el usuario aún no la ha cambiado manualmente
    useEffect(() => {
        if (!inicializadoMonedaRef.current && monedaDefecto) {
            setMonedaFactura(monedaDefecto as any);
            inicializadoMonedaRef.current = true;
        }
    }, [monedaDefecto]);

    const [proveedores, setProveedores] = useState<any[]>([]);
    const [items, setItems] = useState<any[]>([]);
    const [montoFacturaFisica, setMontoFacturaFisica] = useState(0);
    const [itemParaEditar, setItemParaEditar] = useState<any | null>(null);
    const [editandoIndex, setEditandoIndex] = useState<number | null>(null);

    // Gestión de Borradores en Base de Datos
    const [borradorId, setBorradorId] = useState<number | null>(null);
    const [modalBorradoresAbierto, setModalBorradoresAbierto] = useState(false);
    const [cantidadBorradores, setCantidadBorradores] = useState(0);
    const [guardandoBorrador, setGuardandoBorrador] = useState(false);

    // Auto-recuperación local ante fallas de energía o cierres inesperados
    const [borradorLocalDetectado, setBorradorLocalDetectado] = useState<any | null>(null);
    const ignorarGuardadoLocalRef = useRef(false);

    const consultarCantidadBorradores = async () => {
        try {
            const res = await api.get('/compras/borradores');
            if (Array.isArray(res.data)) {
                setCantidadBorradores(res.data.length);
            }
        } catch {}
    };

    useEffect(() => {
        consultarCantidadBorradores();
    }, []);

    // 1. Detección inicial de borrador local (Crash Recovery)
    useEffect(() => {
        try {
            const raw = localStorage.getItem('ventassoft_borrador_compra_local');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && ((Array.isArray(parsed.items) && parsed.items.length > 0) || (parsed.cabecera?.NumeroFactura && String(parsed.cabecera.NumeroFactura).trim() !== ''))) {
                    setBorradorLocalDetectado(parsed);
                }
            }
        } catch (e) {
            console.warn("Error leyendo borrador local:", e);
        }
    }, []);

    // 2. Auto-guardado local silencioso
    useEffect(() => {
        if (ignorarGuardadoLocalRef.current) return;
        if (items.length > 0 || (cabecera.NumeroFactura && String(cabecera.NumeroFactura).trim() !== '')) {
            const payload = {
                cabecera,
                items,
                monedaFactura,
                montoFacturaFisica,
                borradorId,
                fechaGuardado: new Date().toISOString()
            };
            localStorage.setItem('ventassoft_borrador_compra_local', JSON.stringify(payload));
        }
    }, [cabecera, items, monedaFactura, montoFacturaFisica, borradorId]);

    const restaurarAvanceLocal = () => {
        if (!borradorLocalDetectado) return;
        const monRestaurada = borradorLocalDetectado.monedaFactura || monedaFactura;
        if (borradorLocalDetectado.monedaFactura) {
            inicializadoMonedaRef.current = true;
            setMonedaFactura(borradorLocalDetectado.monedaFactura);
        }
        if (borradorLocalDetectado.cabecera) {
            setCabecera({
                ...borradorLocalDetectado.cabecera,
                TasaCambio: normalizarTasaParaMoneda(monRestaurada, borradorLocalDetectado.cabecera.TasaCambio),
                TasaBCV: Number(borradorLocalDetectado.cabecera.TasaBCV) > 0 ? Number(borradorLocalDetectado.cabecera.TasaBCV) : (tasaVES > 0 ? tasaVES : 1),
            });
        }
        if (Array.isArray(borradorLocalDetectado.items)) setItems(borradorLocalDetectado.items);
        if (borradorLocalDetectado.montoFacturaFisica !== undefined) setMontoFacturaFisica(borradorLocalDetectado.montoFacturaFisica);
        if (borradorLocalDetectado.borradorId) setBorradorId(borradorLocalDetectado.borradorId);
        setBorradorLocalDetectado(null);
        toast.success("Factura restaurada desde la sesión previa.", "Recuperación de Datos");
    };

    const descartarAvanceLocal = () => {
        localStorage.removeItem('ventassoft_borrador_compra_local');
        setBorradorLocalDetectado(null);
        toast.info("Borrador local descartado.", "Recuperación de Datos");
    };

    const limpiarFormulario = () => {
        ignorarGuardadoLocalRef.current = true;
        localStorage.removeItem('ventassoft_borrador_compra_local');
        setBorradorId(null);
        setItems([]);
        setMontoFacturaFisica(0);
        setCabecera({
            ProveedorId: 1,
            AlmacenId: 4,
            FechaFactura: new Date().toISOString().split('T')[0],
            NumeroFactura: '',
            NumeroControl: '',
            TasaCambio: obtenerTasaDefectoPorMoneda(monedaFactura),
            TasaBCV: tasaVES > 0 ? tasaVES : 1,
        });
        setTimeout(() => {
            ignorarGuardadoLocalRef.current = false;
        }, 300);
    };

    const cargarBorradorDesdeModal = (data: any) => {
        const { compra, detalle } = data;
        if (detalle) {
            const monBorrador = detalle.Moneda || compra.Moneda || monedaFactura;
            if (monBorrador) {
                inicializadoMonedaRef.current = true;
                setMonedaFactura(monBorrador);
            }
            setCabecera({
                ProveedorId: detalle.ProveedorId || compra.ProveedorId || 1,
                AlmacenId: 4,
                FechaFactura: detalle.FechaFactura || (compra.FechaDocumento ? String(compra.FechaDocumento).split('T')[0] : new Date().toISOString().split('T')[0]),
                NumeroFactura: detalle.NumeroFactura || compra.NumeroFactura || '',
                NumeroControl: detalle.NumeroControl || compra.Control || '',
                TasaCambio: normalizarTasaParaMoneda(monBorrador, detalle.TasaCambio || compra.TasaCambio || 1),
                TasaBCV: Number(detalle.TasaBCV || compra.TasaBCV) > 0 ? Number(detalle.TasaBCV || compra.TasaBCV) : (tasaVES > 0 ? tasaVES : 1),
            });
            if (detalle.MontoTotalFactura !== undefined) setMontoFacturaFisica(detalle.MontoTotalFactura);
            if (Array.isArray(detalle.Items)) setItems(detalle.Items);
        }
        setBorradorId(compra.Id);
        setBorradorLocalDetectado(null);
        toast.success(`Borrador N° ${compra.NumeroFactura} cargado. Puedes continuar editando o procesar.`, "Factura Pendiente");
    };

    const guardarBorradorEnBD = async () => {
        if (!String(cabecera.NumeroFactura).trim()) {
            toast.warning("Ingrese el N° de Factura para guardar el borrador.", "Borrador de Factura");
            return;
        }
        if (items.length === 0) {
            toast.warning("Debe agregar al menos un producto para guardar el borrador.", "Borrador de Factura");
            return;
        }

        try {
            setGuardandoBorrador(true);
            const payload = {
                CompraId: borradorId,
                ...cabecera,
                Moneda: monedaFactura,
                MontoTotalFactura: montoFacturaFisica,
                SubtotalNeto: totales.neto,
                MontoIVA: totales.iva,
                Items: items
            };

            const res = await api.post('/compras/borrador', payload);
            if (res.data?.compraId) {
                setBorradorId(res.data.compraId);
            }
            localStorage.removeItem('ventassoft_borrador_compra_local');
            consultarCantidadBorradores();
            toast.success("Factura guardada como borrador pendiente exitosamente.", "Factura Guardada");
        } catch (error: any) {
            console.error("Error al guardar borrador:", error);
            toast.error(error.response?.data?.mensaje || "Error al guardar el borrador", "Facturas");
        } finally {
            setGuardandoBorrador(false);
        }
    };

    // Símbolo de la moneda activa en la factura
    const simboloFactura = monedaFactura === 'VES' ? 'Bs.' : monedaFactura === 'COP' ? 'COP$' : '$';

    // Formateador directo para montos que ya están en la moneda de la factura (evita re-multiplicar por la tasa)
    const formatearMontoFactura = (monto: number) => {
        const n = Number(monto) || 0;
        if (monedaFactura === 'COP') {
            return `${simboloFactura} ${n.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
        }
        return `${simboloFactura} ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    // Estilos y manejadores para inputs limpios
    const inputCleanStyle = "bg-transparent text-right font-bold outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";
    const headerInputStyle = "w-full bg-slate-700 border-none rounded-lg p-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";
    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => e.target.select();

    useEffect(() => {
        api.get('/proveedores')
            .then(res => {
                setProveedores(res.data);
            })
            .catch(err => console.error("Error cargando proveedores", err));
    }, []);

    const agregarItemAFactura = (articulo: any, config: any) => {
        const { 
            cantidad, 
            costo, 
            costoUnitarioNeto, 
            costoUnitarioConIva, 
            porcentajeIva, 
            tieneIVA, 
            precioVenta,
            cantBultos,
            unidXBulto,
            costoBulto,
            fechaVencimiento,
            costoUnitarioUSD,
            costoUnitarioVES,
            costoUnitarioCOP,
            precioVentaUSD,
            precioVentaVES,
            precioVentaCOP,
            utilidadEsperada,
        } = config;
    
        if (cantidad > 0) {
            // Costo neto unitario en la moneda de la factura
            const costoNeto = costoUnitarioNeto !== undefined 
                ? Number(costoUnitarioNeto) 
                : Number(costo || 0);

            // Porcentaje real del IVA seleccionado (0 para exento, 5, 16, 19, etc.)
            const pctIva = Boolean(tieneIVA) 
                ? (porcentajeIva !== undefined ? Number(porcentajeIva) : 16)
                : 0;

            const subtotalNeto = costoNeto * cantidad;
            const valorIVA = pctIva > 0 ? (subtotalNeto * (pctIva / 100)) : 0;
            const subtotalItem = subtotalNeto + valorIVA;

            const costoConIva = costoUnitarioConIva !== undefined
                ? Number(costoUnitarioConIva)
                : (costoNeto * (1 + pctIva / 100));

            const margen = utilidadEsperada !== undefined
                ? Number(utilidadEsperada)
                : (precioVenta > 0 
                    ? ((precioVenta - costoConIva) / precioVenta) * 100 
                    : 0);
    
            const nuevoItem = {
                ArticuloId: articulo?.Id || articulo?.id || itemParaEditar?.ArticuloId,
                Nombre: articulo?.Nombre || articulo?.Producto || itemParaEditar?.Nombre,
                Codigo: articulo?.Codigo || itemParaEditar?.Codigo || '',
                Cantidad: cantidad,
                cantBultos: cantBultos || 1,
                unidXBulto: unidXBulto || cantidad,
                costoBulto: costoBulto || (costoNeto * (unidXBulto || 1)),
                CostoUnitario: Number(costoNeto.toFixed(4)),
                CostoUnitarioConIva: Number(costoConIva.toFixed(4)),
                PorcentajeIVA: pctIva,
                TieneIVA: pctIva > 0,
                ValorIVA: Number(valorIVA.toFixed(2)),
                PrecioVenta: Number(precioVenta || 0),
                CostoUnitarioUSD: costoUnitarioUSD,
                CostoUnitarioVES: costoUnitarioVES,
                CostoUnitarioCOP: costoUnitarioCOP,
                PrecioVentaUSD: precioVentaUSD,
                PrecioVentaVES: precioVentaVES,
                PrecioVentaCOP: precioVentaCOP,
                Margen: margen,
                UtilidadEsperada: margen,
                Subtotal: Number(subtotalItem.toFixed(2)),
                FechaVencimiento: fechaVencimiento || itemParaEditar?.FechaVencimiento || ''
            };

            if (editandoIndex !== null && editandoIndex >= 0) {
                setItems(prev => prev.map((el, idx) => idx === editandoIndex ? nuevoItem : el));
                setEditandoIndex(null);
                setItemParaEditar(null);
            } else {
                setItems(prev => [...prev, nuevoItem]);
            }
        }
    };

    const editarItem = (index: number) => {
        setItemParaEditar(items[index]);
        setEditandoIndex(index);
        setIsModalOpen(true);
    };

    const abrirModalNuevo = () => {
        setItemParaEditar(null);
        setEditandoIndex(null);
        setIsModalOpen(true);
    };

    const cerrarModal = () => {
        setIsModalOpen(false);
        setItemParaEditar(null);
        setEditandoIndex(null);
    };

    const eliminarItem = (index: number) => {
        setItems(items.filter((_, i) => i !== index));
    };

    // Totales calculados directamente en la moneda de la factura
    const totales = items.reduce((acc, el) => {
        const netoLinea = el.CostoUnitario * el.Cantidad;
        return {
            neto: acc.neto + netoLinea,
            iva: acc.iva + el.ValorIVA,
            total: acc.total + el.Subtotal
        };
    }, { neto: 0, iva: 0, total: 0 });

    // Cuadre exacto en la misma moneda de la factura física
    const diferenciaFisico = montoFacturaFisica - totales.total;

    // Equivalente en USD calculado dividiendo por la tasa ingresada en la cabecera
    const tasaEfectiva = normalizarTasaParaMoneda(monedaFactura, cabecera.TasaCambio);
    const totalUSD = monedaFactura === 'USD'
        ? totales.total
        : (tasaEfectiva > 0 ? (totales.total / tasaEfectiva) : totales.total);

    const guardarFacturaCompleta = async () => {
        if (items.length === 0) {
            toast.warning("Debe agregar al menos un producto a la factura.", "Factura de Compra");
            return;
        }
        if (!cabecera.NumeroFactura) {
            toast.warning("Ingrese el N° de Factura.", "Factura de Compra");
            return;
        }

        if (Math.abs(diferenciaFisico) > 1) {
            const confirmar = await showConfirm({
                title: 'Diferencia en Factura',
                message: `La factura no cuadra con el físico (Diferencia: ${formatearMontoFactura(diferenciaFisico)}).\n\n¿Desea procesar de todas formas?`,
                variant: 'warning',
                confirmText: 'Procesar de Todos Modos',
                cancelText: 'Revisar Montos'
            });
            if (!confirmar) return;
        }

        try {
            const tasaFacturaSegura = normalizarTasaParaMoneda(monedaFactura, cabecera.TasaCambio);
            const tasaBCVSegura = Number(cabecera.TasaBCV) > 0 ? Number(cabecera.TasaBCV) : (tasaVES > 0 ? tasaVES : 1);
            const tasaCOPSegura = tasaCOP > 0 ? tasaCOP : 4000;
            const factorDif = (monedaFactura === 'USD' && tasaFacturaSegura > tasaBCVSegura && tasaBCVSegura > 0)
                ? (tasaFacturaSegura / tasaBCVSegura)
                : 1;

            const payload = {
                CompraId: borradorId, // Envía el ID si existía como borrador
                ...cabecera,
                TasaCambio: tasaFacturaSegura,
                TasaBCV: tasaBCVSegura,
                Moneda: monedaFactura,
                MontoTotalFactura: montoFacturaFisica,
                SubtotalNeto: totales.neto,
                MontoIVA: totales.iva,
                Items: items.map(item => {
                    const cNeto = Number(item.CostoUnitario) || 0;
                    const pVenta = Number(item.PrecioVenta) || 0;

                    let cUSD = cNeto;
                    let cCOP = cNeto;
                    let cVES = cNeto;
                    let pUSD = pVenta;
                    let pCOP = pVenta;
                    let pVES = pVenta;

                    if (monedaFactura === 'COP') {
                        cCOP = Number(cNeto.toFixed(2));
                        cUSD = Number((cCOP / tasaFacturaSegura).toFixed(4));
                        cVES = Number((cUSD * tasaBCVSegura).toFixed(2));

                        pCOP = Math.round(pVenta);
                        pUSD = Number((pCOP / tasaFacturaSegura).toFixed(4));
                        pVES = Number((pUSD * tasaBCVSegura).toFixed(2));
                    } else if (monedaFactura === 'VES') {
                        const divVES = tasaBCVSegura > 0 ? tasaBCVSegura : tasaFacturaSegura;
                        cVES = Number(cNeto.toFixed(2));
                        cUSD = Number((cVES / divVES).toFixed(4));
                        cCOP = Number((cUSD * tasaCOPSegura).toFixed(2));

                        pVES = Number(pVenta.toFixed(2));
                        pUSD = Number((pVES / divVES).toFixed(4));
                        pCOP = Math.round(pUSD * tasaCOPSegura);
                    } else {
                        cUSD = Number((cNeto * factorDif).toFixed(4));
                        cVES = Number((cNeto * tasaFacturaSegura).toFixed(2));
                        cCOP = Number((cUSD * tasaCOPSegura).toFixed(2));

                        pUSD = Number(pVenta.toFixed(4));
                        pVES = Number((pUSD * tasaBCVSegura).toFixed(2));
                        pCOP = Math.round(pUSD * tasaCOPSegura);
                    }

                    return {
                        ArticuloId: item.ArticuloId,
                        Cantidad: item.Cantidad,
                        CostoUnitario: item.CostoUnitario,
                        PrecioVenta: item.PrecioVenta,
                        MontoImpuesto: item.ValorIVA,
                        LlevaIva: item.TieneIVA,
                        PorcentajeIva: item.PorcentajeIVA,
                        CostoUnitarioUSD: cUSD,
                        CostoUnitarioVES: cVES,
                        CostoUnitarioCOP: cCOP,
                        PrecioVentaUSD: pUSD,
                        PrecioVentaVES: pVES,
                        PrecioVentaCOP: pCOP,
                    };
                })
            };

            await api.post('/compras/completa', payload);
            toast.success("Compra procesada e inventario actualizado exitosamente.", "Compras");
            limpiarFormulario();
            consultarCantidadBorradores();
        } catch (error) {
            toast.error("Error al procesar la factura.", "Compras");
        }
    };

    return (
        <div className="space-y-6 font-sans">
            {/* HEADER BREADCRUMB */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
                        <Link to="/dashboard" className="hover:text-indigo-600">
                            Inicio
                        </Link>
                        <ChevronRight size={12} />
                        <span className="text-slate-700">Compras</span>
                    </div>
                    <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                        <Truck size={24} className="text-indigo-600" />
                        Registro de Compras
                    </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => setModalBorradoresAbierto(true)}
                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs sm:text-sm py-2 sm:py-2.5 px-3.5 sm:px-4 rounded-xl flex items-center gap-2 transition-all shadow-xs cursor-pointer active:scale-95"
                    >
                        <FileClock size={16} className="text-indigo-600" />
                        <span>Facturas Pendientes</span>
                        {cantidadBorradores > 0 && (
                            <span className="px-2 py-0.5 bg-indigo-600 text-white font-black rounded-full text-[10px] animate-pulse">
                                {cantidadBorradores}
                            </span>
                        )}
                    </button>
                    {items.length > 0 && (
                        <button
                            type="button"
                            onClick={limpiarFormulario}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 font-bold text-xs sm:text-sm py-2 sm:py-2.5 px-3 rounded-xl flex items-center gap-1.5 transition-all shadow-xs"
                            title="Limpiar formulario"
                        >
                            <RotateCcw size={14} />
                            <span>Limpiar</span>
                        </button>
                    )}
                    <Link to="/compras/historial" className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-xs sm:text-sm py-2 sm:py-2.5 px-3.5 sm:px-4 rounded-xl flex items-center gap-1.5 transition-all">
                        <span>Historial</span>
                        <ChevronRight size={14} />
                    </Link>
                </div>
            </div>

            {/* BANNER 1: RECUPERACIÓN ANTE FALLAS / APAGONES */}
            {borradorLocalDetectado && (
                <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-slate-800 animate-in fade-in slide-in-from-top-2 duration-300 shadow-sm">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-xs shrink-0">
                            <AlertCircle size={22} />
                        </div>
                        <div>
                            <p className="font-black text-sm text-amber-950 uppercase tracking-tight">
                                Recuperación Automática de Sesión
                            </p>
                            <p className="text-xs text-amber-900/90 font-medium">
                                Se detectó una factura no procesada guardada en este equipo ({borradorLocalDetectado.cabecera?.NumeroFactura ? `Factura N° ${borradorLocalDetectado.cabecera.NumeroFactura}` : 'Sin número'}, {borradorLocalDetectado.items?.length || 0} productos). ¿Deseas restaurar tu avance?
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        <button
                            type="button"
                            onClick={descartarAvanceLocal}
                            className="px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100 rounded-xl transition-colors cursor-pointer"
                        >
                            Descartar
                        </button>
                        <button
                            type="button"
                            onClick={restaurarAvanceLocal}
                            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer"
                        >
                            Restaurar Avance
                        </button>
                    </div>
                </div>
            )}

            {/* BANNER 2: BORRADOR ACTIVO VINCULADO EN BASE DE DATOS */}
            {borradorId && (
                <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-indigo-900 shadow-xs">
                    <div className="flex items-center gap-2.5">
                        <span className="px-2 py-0.5 bg-indigo-600 text-white rounded-md text-[11px] font-mono font-bold">
                            Borrador #{borradorId}
                        </span>
                        <p className="text-xs font-bold text-indigo-950">
                            Estás editando la factura pendiente N° <span className="font-mono font-black">{cabecera.NumeroFactura || '(Sin número)'}</span>. Los cambios se guardarán sobre este borrador.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={limpiarFormulario}
                        className="text-xs text-indigo-700 hover:text-indigo-900 font-bold underline self-end sm:self-auto cursor-pointer"
                    >
                        Desvincular / Nueva Factura
                    </button>
                </div>
            )}

            <div className="bg-white shadow-xl rounded-2xl overflow-hidden border border-slate-200/80">
                {/* CABECERA */}
                <div className="bg-gradient-to-br from-[#151529] via-[#1c1c38] to-[#25254d] p-6 text-white border-b border-[#2d2d56]">
                    <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                        <span className="text-xs font-bold text-slate-300 uppercase tracking-wide">Factura de Mercancía Recibida</span>

                        <div className="flex items-center gap-3">
                            <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Moneda Factura</label>
                                <select 
                                    className="bg-slate-700 text-white font-bold text-xs rounded-lg px-3 py-1.5 outline-none border border-slate-600 focus:ring-2 focus:ring-blue-500"
                                    value={monedaFactura}
                                    onChange={(e) => {
                                        inicializadoMonedaRef.current = true;
                                        setMonedaFactura(e.target.value as any);
                                    }}
                                >
                                    <option value="VES">🇻🇪 Bolívares (VES)</option>
                                    <option value="USD">🇺🇸 Dólares (USD)</option>
                                    <option value="COP">🇨🇴 Pesos (COP)</option>
                                </select>
                            </div>

                            <div className="bg-white/5 p-3 rounded-xl border border-white/10 shadow-inner">
                                <p className="text-[10px] font-bold text-slate-400 uppercase text-right">Monto Factura Física ({simboloFactura})</p>
                                <NumericInput
                                    className={`${inputCleanStyle} w-40 text-white text-xl`}
                                    value={montoFacturaFisica}
                                    onFocus={handleFocus}
                                    onChange={e => setMontoFacturaFisica(Number(e.target.value))}
                                />
                            </div>
                        </div>
                    </div>

                    <div className={`grid grid-cols-1 ${monedaFactura === 'USD' ? 'md:grid-cols-6' : 'md:grid-cols-5'} gap-4`}>
                        <div className="space-y-1 md:col-span-2">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1"><User size={12} /> Proveedor</label>
                            <select className="w-full bg-slate-700 border-none rounded-lg p-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                                value={cabecera.ProveedorId} onChange={e => setCabecera({ ...cabecera, ProveedorId: Number(e.target.value) })}>
                                <option value="">Seleccione...</option>
                                {Array.isArray(proveedores) && proveedores.map((p: any) => (
                                    <option key={p.Id || p.id} value={p.Id || p.id}>
                                        {p.Nombre || p.razonSocial || p.RazonSocial}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase">N° Factura</label>
                            <input type="text" className="w-full bg-slate-700 border-none rounded-lg p-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                                value={cabecera.NumeroFactura} onChange={e => setCabecera({ ...cabecera, NumeroFactura: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1"><Calendar size={12} /> Fecha</label>
                            <input type="date" className="w-full bg-slate-700 border-none rounded-lg p-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                                value={cabecera.FechaFactura} onChange={e => setCabecera({ ...cabecera, FechaFactura: e.target.value })} />
                        </div>

                        {monedaFactura === 'USD' ? (
                            <>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-amber-300 uppercase text-right block font-mono">
                                        Tasa Proveedor (Bs./$)
                                    </label>
                                    <NumericInput
                                        className={`${headerInputStyle} text-right font-mono text-amber-300 font-bold border border-amber-400/40 bg-slate-800`}
                                        value={cabecera.TasaCambio}
                                        onFocus={handleFocus}
                                        onChange={e => setCabecera({ ...cabecera, TasaCambio: Number(e.target.value) })} />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-sky-300 uppercase text-right block font-mono">
                                        Tasa Oficial BCV (Bs./$)
                                    </label>
                                    <NumericInput
                                        className={`${headerInputStyle} text-right font-mono text-sky-300 font-bold border border-sky-400/40 bg-slate-800`}
                                        value={cabecera.TasaBCV}
                                        onFocus={handleFocus}
                                        onChange={e => setCabecera({ ...cabecera, TasaBCV: Number(e.target.value) })} />
                                </div>
                            </>
                        ) : (
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase text-right block font-mono">
                                    Tasa de Cambio ({monedaFactura === 'COP' ? `1 USD = ${cabecera.TasaCambio} COP$` : `1 USD = ${cabecera.TasaCambio} Bs.`})
                                </label>
                                <NumericInput
                                    className={`${headerInputStyle} text-right font-mono text-green-400 font-bold`}
                                    value={cabecera.TasaCambio}
                                    onFocus={handleFocus}
                                    onChange={e => setCabecera({ ...cabecera, TasaCambio: Number(e.target.value) })} />
                            </div>
                        )}
                    </div>

                    {monedaFactura === 'USD' && cabecera.TasaCambio > cabecera.TasaBCV && cabecera.TasaBCV > 0 && (
                        <div className="mt-4 p-3 bg-blue-500/10 border border-blue-400/30 rounded-xl flex flex-wrap items-center justify-between text-xs text-blue-200 gap-2">
                            <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 bg-blue-500 text-white font-extrabold text-[10px] rounded-md tracking-wider uppercase">
                                    Doble Tasa Activa
                                </span>
                                <span>
                                    Protección de Brecha Cambiaria: Factor <strong>x{(cabecera.TasaCambio / cabecera.TasaBCV).toFixed(4)}</strong> (+{(((cabecera.TasaCambio / cabecera.TasaBCV) - 1) * 100).toFixed(2)}% al costo indexado para ventas a tasa BCV).
                                </span>
                            </div>
                            <span className="text-[11px] text-blue-300 font-mono">
                                1 USD Proveedor ({cabecera.TasaCambio.toLocaleString('es-VE')} Bs.) = {(cabecera.TasaCambio / cabecera.TasaBCV).toFixed(4)} USD a BCV ({cabecera.TasaBCV.toLocaleString('es-VE')} Bs.)
                            </span>
                        </div>
                    )}
                </div>

                {/* CUERPO */}
                <div className="p-4 sm:p-6 lg:p-8">
                    {/* MONITOR DE CUADRE */}
                    <div className={`mb-6 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-lg transition-all ${Math.abs(diferenciaFisico) < 1 && montoFacturaFisica > 0 ? 'bg-green-600' : 'bg-amber-500'} text-white`}>
                        <div className="flex items-center gap-4">
                            {Math.abs(diferenciaFisico) < 1 && montoFacturaFisica > 0 ? <CheckCircle size={32} /> : <AlertCircle size={32} />}
                            <div>
                                <p className="text-[10px] font-bold uppercase opacity-80">Diferencia vs Físico ({monedaFactura})</p>
                                <p className="text-3xl font-black font-mono">
                                    {formatearMontoFactura(diferenciaFisico)}
                                </p>
                            </div>
                        </div>
                        <div className="text-right flex gap-6 self-end sm:self-auto">
                            <div>
                                <p className="text-[10px] font-bold uppercase opacity-80 text-right">Subtotal Neto</p>
                                <p className="text-xl font-bold">{formatearMontoFactura(totales.neto)}</p>
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase opacity-80 text-right">Total IVA</p>
                                <p className="text-xl font-bold text-orange-200">{formatearMontoFactura(totales.iva)}</p>
                            </div>
                        </div>
                    </div>

                    <button onClick={abrirModalNuevo} className="mb-6 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 sm:px-8 rounded-xl flex items-center gap-2 transition-all shadow-md active:scale-95 text-sm sm:text-base">
                        <Plus size={20} /> Añadir Producto a la Compra
                    </button>

                    <div className="border border-gray-100 rounded-2xl overflow-hidden shadow-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-gray-50 text-gray-400 text-[10px] uppercase tracking-wider font-black border-b">
                                <tr>
                                    <th className="p-4">Artículo</th>
                                    <th className="p-4 text-center">Cant.</th>
                                    <th className="p-4 text-right">Costo Unit. ({simboloFactura})</th>
                                    <th className="p-4 text-right">IVA ({simboloFactura})</th>
                                    <th className="p-4 text-right bg-green-50 text-green-700">P. Venta ({simboloFactura})</th>
                                    <th className="p-4 text-center text-blue-600">Margen %</th>
                                    <th className="p-4 text-right">Subtotal ({simboloFactura})</th>
                                    <th className="p-4 text-center"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {items.map((item, index) => (
                                    <tr key={index} className="hover:bg-blue-50/30 transition-colors group">
                                        <td className="p-4">
                                            <p className="font-bold text-gray-700">{item.Nombre}</p>
                                            {item.TieneIVA ? (
                                                <span className="text-[9px] bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded font-bold">
                                                    IVA {item.PorcentajeIVA}%
                                                </span>
                                            ) : (
                                                <span className="text-[9px] bg-emerald-100 text-emerald-600 px-1.5 py-0.5 rounded font-bold">
                                                    EXENTO
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-4 text-center font-mono">{item.Cantidad}</td>
                                        <td className="p-4 text-right text-gray-500">{formatearMontoFactura(item.CostoUnitario)}</td>
                                        <td className="p-4 text-right text-orange-400 font-medium">{formatearMontoFactura(item.ValorIVA)}</td>
                                        <td className="p-4 text-right text-green-600 font-bold bg-green-50/30">{formatearMontoFactura(item.PrecioVenta)}</td>
                                        <td className="p-4 text-center">
                                            <span className={`text-xs font-bold px-2 py-1 rounded-full ${item.Margen > 20 ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-500'}`}>
                                                {item.Margen.toFixed(1)}%
                                            </span>
                                        </td>
                                        <td className="p-4 text-right font-bold text-slate-700">{formatearMontoFactura(item.Subtotal)}</td>
                                        <td className="p-4 text-center">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <button 
                                                    type="button" 
                                                    title="Editar ítem"
                                                    onClick={() => editarItem(index)} 
                                                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                >
                                                    <Pencil size={17} />
                                                </button>
                                                <button 
                                                    type="button" 
                                                    title="Eliminar ítem"
                                                    onClick={() => eliminarItem(index)} 
                                                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                >
                                                    <Trash2 size={17} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* TOTALES Y ACCIÓN FINAL */}
                <div className="bg-gray-50 p-4 sm:p-6 lg:p-8 flex flex-col md:flex-row justify-between items-center border-t border-gray-100 gap-6">
                    <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-center gap-4 w-full md:w-auto">
                        <div className="p-3 bg-green-100 rounded-lg text-green-600"><Coins /></div>
                        <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase">
                                {monedaFactura === 'USD' ? 'Equivalente en Bolívares' : 'Equivalente en USD (Divisa)'}
                            </p>
                            <p className="text-xl font-black text-green-700">
                                {monedaFactura === 'USD'
                                    ? `Bs. ${(totales.total * (cabecera.TasaCambio > 0 ? cabecera.TasaCambio : (tasaVES || 1))).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                    : `$ ${totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col items-center md:items-end gap-2 w-full md:w-auto">
                        <span className="text-[10px] font-bold text-gray-400 uppercase">Total General a Registrar ({simboloFactura})</span>
                        <span className="text-3xl sm:text-5xl font-black text-slate-800">{formatearMontoFactura(totales.total)}</span>
                        
                        <div className="flex flex-wrap items-center gap-2.5 mt-3 w-full sm:w-auto">
                            <button
                                type="button"
                                disabled={items.length === 0 || !String(cabecera.NumeroFactura).trim() || guardandoBorrador}
                                onClick={guardarBorradorEnBD}
                                className={`flex-1 sm:flex-initial px-5 sm:px-7 py-3.5 sm:py-4 rounded-2xl font-black text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 ${
                                    items.length > 0 && String(cabecera.NumeroFactura).trim()
                                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white hover:-translate-y-0.5 cursor-pointer'
                                        : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                }`}
                                title="Guarda la factura en la base de datos como pendiente sin sumar existencias al stock"
                            >
                                <BookmarkCheck size={18} /> {guardandoBorrador ? 'GUARDANDO...' : 'GUARDAR BORRADOR'}
                            </button>

                            <button
                                type="button"
                                disabled={items.length === 0}
                                onClick={guardarFacturaCompleta}
                                className={`flex-1 sm:flex-initial px-7 sm:px-11 py-3.5 sm:py-4 rounded-2xl font-black text-xs sm:text-sm shadow-xl transition-all flex items-center justify-center gap-2 ${
                                    items.length > 0 && Math.abs(diferenciaFisico) < 5
                                        ? 'bg-green-600 hover:bg-green-700 text-white hover:-translate-y-0.5 cursor-pointer'
                                        : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                }`}
                            >
                                <Save size={18} /> PROCESAR COMPRA
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {isModalOpen && (
                <ModalArticulo
                    abierto={isModalOpen}
                    alCerrar={cerrarModal}
                    articuloParaEditar={itemParaEditar}
                    onSelect={agregarItemAFactura}
                    tipo="compra"
                    monedaCompra={monedaFactura}
                    tasaCambio={tasaEfectiva}
                    tasaBCV={cabecera.TasaBCV}
                />
            )}

            {modalBorradoresAbierto && (
                <ModalFacturasPendientes
                    abierto={modalBorradoresAbierto}
                    alCerrar={() => {
                        setModalBorradoresAbierto(false);
                        consultarCantidadBorradores();
                    }}
                    onSeleccionar={cargarBorradorDesdeModal}
                />
            )}
        </div>
    );
};

export default ComprasPage;