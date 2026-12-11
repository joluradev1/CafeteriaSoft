import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import api from '../api';
import { ShoppingCart, User, Plus, Save, Trash2, Coins, MapPin, Phone, CreditCard, Search, Banknote, History, Printer, Lock, Percent, Sparkles, PauseCircle, Clock, RotateCcw, X } from 'lucide-react';
import { ModalArticulo } from '../components/ModalArticulo';
import { TicketVenta } from '../components/TicketVenta';
import { ModalCajaApertura } from '../components/ModalCajaApertura';
import { ModalCajaCierre } from '../components/ModalCajaCierre';
import { ModalHistorialTasas } from '../components/ModalHistorialTasas';
import { ModalAutorizarDescuentoUSD } from '../components/ModalAutorizarDescuentoUSD';
import { NumericInput } from '../components/NumericInput';
import { useCurrency, type MonedaTipo } from '../context/CurrencyContext';
import { useAuth } from '../auth/AuthContext';
import { useCustomDialog } from '../context/CustomDialogContext';

const FORMAS_PAGO_OPTIONS: { value: string; label: string }[] = [
    { value: 'EFECTIVO_BS', label: 'Efectivo Bs' },
    { value: 'EFECTIVO_USD', label: 'Efectivo USD' },
    { value: 'EFECTIVO_COP', label: 'Efectivo COP' },
    { value: 'PAGO_MOVIL', label: 'Pago Móvil' },
    { value: 'TARJETA_DEBITO', label: 'Punto de Venta / Débito' },
    { value: 'TARJETA_CREDITO', label: 'Tarjeta Crédito' },
    { value: 'TRANSFERENCIA', label: 'Transferencia' },
    { value: 'ZELLE', label: 'Zelle' },
    { value: 'BINANCE', label: 'Binance (USDT)' },
    { value: 'CASHEA', label: 'Cashea' },
    { value: 'BIOPAGO', label: 'Biopago' },
    { value: 'NEKI', label: 'Nequi' },
    { value: 'PIX', label: 'PIX' },
];

function monedaSugeridaParaForma(forma: string): string {
    switch (forma) {
        case 'EFECTIVO_BS':
        case 'PAGO_MOVIL':
        case 'TRANSFERENCIA':
        case 'BIOPAGO':
            return 'VES';
        case 'EFECTIVO_COP':
        case 'NEKI':
            return 'COP';
        case 'EFECTIVO_USD':
        case 'TARJETA_DEBITO':
        case 'TARJETA_CREDITO':
        case 'ZELLE':
        case 'BINANCE':
        case 'CASHEA':
            return 'USD';
        case 'PIX':
            return 'BRL';
        default:
            return 'USD';
    }
}

function resolverFormaPagoParaMoneda(formaActual: string | undefined, monedaTarget: MonedaTipo): string {
    if (!formaActual) {
        if (monedaTarget === 'VES') return 'EFECTIVO_BS';
        if (monedaTarget === 'COP') return 'EFECTIVO_COP';
        if (monedaTarget === 'BRL') return 'PIX';
        return 'EFECTIVO_USD';
    }

    const metodosVES = ['PAGO_MOVIL', 'TRANSFERENCIA', 'BIOPAGO', 'EFECTIVO_BS'];
    const metodosUSD = ['ZELLE', 'BINANCE', 'CASHEA', 'EFECTIVO_USD'];
    const metodosCOP = ['NEKI', 'EFECTIVO_COP'];
    const metodosBRL = ['PIX'];
    const metodosAmbos = ['TARJETA_DEBITO', 'TARJETA_CREDITO'];

    if (monedaTarget === 'VES') {
        if (metodosVES.includes(formaActual) || metodosAmbos.includes(formaActual)) {
            return formaActual;
        }
        return 'EFECTIVO_BS';
    }

    if (monedaTarget === 'USD') {
        if (metodosUSD.includes(formaActual) || metodosAmbos.includes(formaActual)) {
            return formaActual;
        }
        return 'EFECTIVO_USD';
    }

    if (monedaTarget === 'COP') {
        if (metodosCOP.includes(formaActual)) {
            return formaActual;
        }
        return 'EFECTIVO_COP';
    }

    if (monedaTarget === 'BRL') {
        return 'PIX';
    }

    return 'EFECTIVO_USD';
}

const FORMA_LABEL_SHORT: Record<string, string> = {
    PAGO_MOVIL: 'Pago Móvil',
    TRANSFERENCIA: 'Transferencia',
    BIOPAGO: 'BioPago',
    ZELLE: 'Zelle',
    BINANCE: 'Binance',
    CASHEA: 'Cashea',
    TARJETA_DEBITO: 'Débito',
    TARJETA_CREDITO: 'Crédito',
    NEKI: 'Nequi',
    PIX: 'Pix',
};

function toNum(v: string): number {
    const n = parseFloat(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
}

function montoAUsd(monto: number, moneda: string, tasas: { COP: number; VES: number; BRL: number }): number {
    if (moneda === 'USD') return monto;
    if (moneda === 'COP') return tasas.COP > 0 ? monto / tasas.COP : 0;
    if (moneda === 'VES') return tasas.VES > 0 ? monto / tasas.VES : 0;
    if (moneda === 'BRL') return tasas.BRL > 0 ? monto / tasas.BRL : 0;
    return 0;
}

type PagoLine = {
    key: string;
    formaPago: string;
    moneda: string;
    monto: string;
    esVuelto: boolean;
};

const nuevaLineaPago = (esVuelto: boolean, formaInicial?: string, monedaInicial?: string): PagoLine => {
    const forma = formaInicial || (esVuelto ? 'EFECTIVO_USD' : 'EFECTIVO_BS');
    return {
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        formaPago: forma,
        moneda: monedaInicial || monedaSugeridaParaForma(forma),
        monto: '',
        esVuelto,
    };
};

export const VentasPage = () => {
    const navigate = useNavigate();
    const { auth, logout } = useAuth();
    const { toast, showConfirm, showPrompt } = useCustomDialog();
    const userRoles = (auth?.roles || []).map((r) => String(r).toUpperCase());
    const userPermisos = (auth?.permisos || []).map((p) => String(p).toUpperCase());
    const esAdmin = userRoles.includes("MASTER") || userRoles.includes("ADMIN") || userPermisos.includes("ADMIN_CONFIG");

    const { monedaDefecto, monedasActivas, isMonedaActiva, tasaCOP, tasaVES, tasaBRL, formatoTicket, guardarFormatoTicket, formatPrecio, reloadCurrencyConfig, actualizarTasas, monedaTicket } = useCurrency();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalHistorialOpen, setModalHistorialOpen] = useState(false);
    const [ventaParaTicket, setVentaParaTicket] = useState<any>(null);
    const ticketRef = useRef<HTMLDivElement>(null);

    // Sesión de Caja
    const [sesionAbierta, setSesionAbierta] = useState<boolean>(true);
    const [sesionCajaId, setSesionCajaId] = useState<number | null>(null);
    const [showModalApertura, setShowModalApertura] = useState(false);
    const [showModalCierre, setShowModalCierre] = useState(false);

    const verificarSesion = async () => {
        try {
            const res = await api.get('/cajas/sesion');
            if (res.data.abierta) {
                setSesionAbierta(true);
                setSesionCajaId(res.data.sesion.Id);
                setShowModalApertura(false);
            } else {
                setSesionAbierta(false);
                setShowModalApertura(true);
            }
        } catch (error) {
            console.error("Error verificando sesión de caja", error);
        }
    };

    useEffect(() => {
        verificarSesion();
    }, []);

    const [tasas, setTasas] = useState({
        COP: tasaCOP || 4000,
        VES: tasaVES || 820,
        BRL: tasaBRL || 5.5,
    });

    useEffect(() => {
        if (tasaCOP > 0 && tasaVES > 0) {
            setTasas({
                COP: tasaCOP,
                VES: tasaVES,
                BRL: tasaBRL || 5.5,
            });
        }
    }, [tasaCOP, tasaVES, tasaBRL]);

    const [cliente, setCliente] = useState({
        Id: 1,
        Nombre: '',
        Cedula: '',
        Telefono: '',
        Sector: '',
    });

    const [items, setItems] = useState<any[]>([]);
    const [pagos, setPagos] = useState<PagoLine[]>(() => [
        nuevaLineaPago(false)
    ]);
    const [filaEditandoKey, setFilaEditandoKey] = useState<string | null>(null);
    const [filaActivaKey, setFilaActivaKey] = useState<string | null>(null);

    // Descuento en USD con autorización Admin
    const [modalDescuentoOpen, setModalDescuentoOpen] = useState(false);
    const [descuentoPorcentaje, setDescuentoPorcentaje] = useState<number>(0);
    const [descuentoUSD, setDescuentoUSD] = useState<number>(0);
    const [adminAutorizador, setAdminAutorizador] = useState<{ id: number; usuario: string } | null>(null);
    const [adminClaveAutorizacion, setAdminClaveAutorizacion] = useState<string>('');

    // Ofertas y promociones activas
    const [ofertasActivas, setOfertasActivas] = useState<any[]>([]);

    // Ventas Suspendidas / Cotizaciones en Espera + Auto-guardado en localStorage
    const [ventasSuspendidas, setVentasSuspendidas] = useState<any[]>([]);
    const [modalSuspendidasOpen, setModalSuspendidasOpen] = useState(false);
    const [suspendidaActivaId, setSuspendidaActivaId] = useState<number | null>(null);
    const [borradorRestaurado, setBorradorRestaurado] = useState(false);
    const draftKey = `cafeteriasoft_venta_borrador_${auth?.usuario?.id || 'default'}`;

    const cargarVentasSuspendidas = async () => {
        try {
            const res = await api.get('/ventas/suspendidas');
            if (Array.isArray(res.data)) setVentasSuspendidas(res.data);
        } catch (err) {
            console.warn('Error cargando ventas suspendidas:', err);
        }
    };

    useEffect(() => {
        try {
            const raw = localStorage.getItem(draftKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed.items) && parsed.items.length > 0) {
                    setItems(parsed.items);
                    if (parsed.cliente) setCliente(parsed.cliente);
                    if (Array.isArray(parsed.pagos) && parsed.pagos.length > 0) setPagos(parsed.pagos);
                    if (parsed.suspendidaActivaId) setSuspendidaActivaId(parsed.suspendidaActivaId);
                    setBorradorRestaurado(true);
                }
            }
        } catch {}
        cargarVentasSuspendidas();
    }, [draftKey]);

    useEffect(() => {
        try {
            if (items.length > 0 || cliente.Nombre || cliente.Cedula) {
                localStorage.setItem(
                    draftKey,
                    JSON.stringify({ items, cliente, pagos, suspendidaActivaId, ts: Date.now() })
                );
            } else {
                localStorage.removeItem(draftKey);
            }
        } catch {}
    }, [items, cliente, pagos, suspendidaActivaId, draftKey]);

    const suspenderVentaActual = async () => {
        if (items.length === 0) {
            toast.warning('Agrega al menos un producto para suspender o guardar la cotización.', 'Carrito Vacío');
            return;
        }
        const notaInput = await showPrompt({
            title: 'Suspender Venta / Guardar Cotización',
            message: 'Escribe una referencia opcional (ej: "Mesa 3", "Cliente fue por efectivo", "Pedido para llevar"):',
            defaultValue: cliente.Nombre ? `Cotización - ${cliente.Nombre}` : '',
            confirmText: 'Guardar en Espera',
        });
        if (notaInput === null) return;

        try {
            const res = await api.post('/ventas/suspendidas', {
                id: suspendidaActivaId,
                cliente,
                nota: notaInput,
                items,
                pagos,
                descuentoPorcentaje,
                descuentoUSD,
                totalUSD,
            });
            toast.success(res.data?.mensaje || 'Venta guardada en espera.', 'Venta Suspendida');
            setItems([]);
            setCliente({ Id: 1, Nombre: '', Cedula: '', Telefono: '', Sector: '' });
            setPagos([nuevaLineaPago(false)]);
            setDescuentoPorcentaje(0);
            setDescuentoUSD(0);
            setSuspendidaActivaId(null);
            setBorradorRestaurado(false);
            localStorage.removeItem(draftKey);
            await cargarVentasSuspendidas();
        } catch (err: any) {
            toast.error(err?.response?.data?.mensaje || 'No se pudo suspender la venta', 'Error');
        }
    };

    const retomarVentaSuspendida = async (id: number) => {
        if (items.length > 0) {
            const ok = await showConfirm({
                title: 'Reemplazar Carrito Actual',
                message: 'Tienes artículos montados en pantalla. ¿Deseas reemplazarlos con esta venta en espera?',
                variant: 'warning',
                confirmText: 'Sí, Retomar',
                cancelText: 'Cancelar',
            });
            if (!ok) return;
        }
        try {
            const res = await api.post(`/ventas/suspendidas/${id}/retomar`);
            const data = res.data;
            setItems(Array.isArray(data.items) ? data.items : []);
            if (data.cliente) setCliente(data.cliente);
            if (Array.isArray(data.pagos) && data.pagos.length > 0) setPagos(data.pagos);
            else setPagos([nuevaLineaPago(false)]);
            setSuspendidaActivaId(data.Id);
            setBorradorRestaurado(false);
            setModalSuspendidasOpen(false);
            if (Array.isArray(data.alertas) && data.alertas.length > 0) {
                toast.warning(data.alertas.join(' | '), 'Revisar Stock al Retomar');
            } else {
                toast.success(`Venta ${data.Codigo} retomada correctamente.`, 'Venta en Espera');
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.mensaje || 'No se pudo retomar la venta', 'Error');
        }
    };

    const descartarVentaSuspendida = async (id: number) => {
        const ok = await showConfirm({
            title: 'Descartar Venta en Espera',
            message: '¿Seguro que deseas eliminar esta cotización/venta en espera?',
            variant: 'danger',
            confirmText: 'Sí, Descartar',
            cancelText: 'Cancelar',
        });
        if (!ok) return;
        try {
            await api.delete(`/ventas/suspendidas/${id}`);
            if (suspendidaActivaId === id) setSuspendidaActivaId(null);
            await cargarVentasSuspendidas();
            toast.success('Venta en espera descartada.', 'Descartada');
        } catch (err: any) {
            toast.error(err?.response?.data?.mensaje || 'Error al descartar', 'Error');
        }
    };
    // Insumos/Sabores/Toppings para Heladería y Cafetería
    const [modificadoresDisponibles, setModificadoresDisponibles] = useState<any[]>([]);
    const [itemModificadorIdx, setItemModificadorIdx] = useState<number | null>(null);
    const [insumoModSelId, setInsumoModSelId] = useState<number>(0);
    const [cantModSel, setCantModSel] = useState<number>(80);

    const cargarOfertasActivas = async () => {
        try {
            const res = await api.get('/ofertas/activas');
            if (Array.isArray(res.data)) {
                setOfertasActivas(res.data);
            }
        } catch (err) {
            console.warn('Error al cargar ofertas activas:', err);
        }
    };

    const cargarModificadores = async () => {
        try {
            const res = await api.get('/cafeteria/modificadores');
            if (Array.isArray(res.data)) {
                setModificadoresDisponibles(res.data);
                if (res.data.length > 0) setInsumoModSelId(Number(res.data[0].Id));
            }
        } catch (err) {
            console.warn('Error al cargar modificadores de cafetería:', err);
        }
    };

    useEffect(() => {
        cargarOfertasActivas();
        cargarModificadores();
    }, []);

    const handlePrint = useReactToPrint({
        contentRef: ticketRef,
        documentTitle: 'Factura_Venta',
        preserveAfterPrint: false,
    });

    // Buscador de clientes ya registrados
    const [modalClientesOpen, setModalClientesOpen] = useState(false);
    const [busquedaCliente, setBusquedaCliente] = useState('');
    const [clientesResultados, setClientesResultados] = useState<any[]>([]);
    const [cargandoClientes, setCargandoClientes] = useState(false);

    const buscarClientesLista = async (termino: string) => {
        setCargandoClientes(true);
        try {
            const res = await api.get(`/clientes/buscar?q=${encodeURIComponent(termino.trim())}`);
            setClientesResultados(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error('Error buscando clientes:', err);
        } finally {
            setCargandoClientes(false);
        }
    };

    useEffect(() => {
        if (!modalClientesOpen) return;
        const t = setTimeout(() => {
            buscarClientesLista(busquedaCliente);
        }, 200);
        return () => clearTimeout(t);
    }, [busquedaCliente, modalClientesOpen]);

    const seleccionarClienteRegistrado = (c: any) => {
        setCliente({
            Id: Number(c.Id || 1),
            Nombre: c.Nombre || '',
            Cedula: c.Cedula || c.Cedula_Rif || '',
            Telefono: c.Telefono || '',
            Sector: c.Direccion || '',
        });
        setModalClientesOpen(false);
    };

    const buscarCliente = async (cedula: string) => {
        const valor = cedula.trim();
        if (valor.length < 3) return;

        try {
            const res = await api.get(`/clientes/cedula/${valor}`);
            if (res.data) {
                setCliente((prev) => ({
                    ...prev,
                    Id: res.data.Id,
                    Nombre: res.data.Nombre,
                    Cedula: res.data.Cedula_Rif || res.data.Cedula,
                    Telefono: res.data.Telefono || '',
                    Sector: res.data.Direccion || '',
                }));
            }
        } catch (error) {
            setCliente((prev) => ({ ...prev, Id: 1 }));
            console.error('Error buscando cliente:', error);
        }
    };

    const agregarItemAVenta = async (articulo: any, config: any) => {
        const esPreparado = String(articulo.TipoArticulo || '').toUpperCase() === 'PREPARADO';
        const stockDisponible = esPreparado ? 9999 : Number(articulo.Existencia ?? 0);

        if (!esPreparado && stockDisponible <= 0) {
            toast.error(`El artículo "${articulo.Nombre || articulo.Producto}" no tiene stock disponible.`, 'Stock Agotado');
            return;
        }

        const nombreArt = (articulo.Nombre || articulo.Producto || 'Producto').toUpperCase();
        const cantidadInput = await showPrompt({
            title: 'Cantidad a Facturar',
            message: esPreparado
                ? `Ingrese la cantidad para "${nombreArt}"\n(Preparado al momento - descuenta insumos de receta)`
                : `Ingrese la cantidad para "${nombreArt}"\n(Stock disponible: ${stockDisponible} ${articulo.UnidadMedida || 'und'})`,
            defaultValue: '1',
            inputType: 'number',
            min: 1,
            max: stockDisponible,
            confirmText: 'Añadir al Carrito'
        });

        if (cantidadInput === null) return;

        const cantidadAVender = parseInt(cantidadInput);

        if (isNaN(cantidadAVender) || cantidadAVender <= 0) {
            toast.warning('Ingrese una cantidad válida mayor a cero.', 'Cantidad Inválida');
            return;
        }

        if (cantidadAVender > stockDisponible) {
            toast.warning(`Cantidad no permitida. El stock actual es de ${stockDisponible} unidades.`, 'Stock Insuficiente');
            return;
        }

        const precioBase = Number(articulo.PrecioVentaUSD ?? config.precioVenta ?? articulo.PrecioVenta ?? config.costo ?? 0);

        // Comprobar si aplica alguna oferta activa (directa por artículo o por categoría)
        const ofertaArticulo = ofertasActivas.find((o) => o.Tipo === 'ARTICULO' && Number(o.ArticuloId) === Number(articulo.Id));
        const ofertaCategoria = !ofertaArticulo && articulo.CategoriaId
            ? ofertasActivas.find((o) => o.Tipo === 'CATEGORIA' && Number(o.CategoriaId) === Number(articulo.CategoriaId))
            : null;

        const ofertaAplicable = ofertaArticulo || ofertaCategoria;
        let precioFinal = precioBase;
        let esOferta = false;
        let porcentajeOferta = 0;
        let descuentoOferta = 0;
        let nombreOferta = '';
        let ofertaId = null;

        if (ofertaAplicable) {
            porcentajeOferta = Number(ofertaAplicable.PorcentajeDescuento) || 0;
            if (porcentajeOferta > 0) {
                descuentoOferta = Number(((precioBase * porcentajeOferta) / 100).toFixed(4));
                precioFinal = Math.max(0, precioBase - descuentoOferta);
                esOferta = true;
                nombreOferta = ofertaAplicable.Nombre;
                ofertaId = ofertaAplicable.Id;
            }
        }

        setItems((prevItems) => {
            const existe = prevItems.find((item) => item.ArticuloId === articulo.Id);

            if (existe) {
                const cantidadTotalFinal = existe.Cantidad + cantidadAVender;

                if (cantidadTotalFinal > stockDisponible) {
                    toast.warning(`No se puede añadir más. Ya tienes ${existe.Cantidad} en el carrito y el stock máximo es ${stockDisponible}.`, 'Límite de Stock');
                    return prevItems;
                }

                return prevItems.map((item) =>
                    item.ArticuloId === articulo.Id
                        ? { ...item, Cantidad: cantidadTotalFinal, Subtotal: cantidadTotalFinal * item.PrecioUnitario }
                        : item
                );
            } else {
                return [
                    ...prevItems,
                    {
                        ArticuloId: articulo.Id,
                        Nombre: nombreArt,
                        TipoArticulo: articulo.TipoArticulo || 'REVENTA',
                        UnidadMedida: articulo.UnidadMedida || 'und',
                        Cantidad: cantidadAVender,
                        PrecioUnitario: precioFinal,
                        PrecioOriginal: precioBase,
                        DescuentoOferta: descuentoOferta,
                        esOferta,
                        porcentajeOferta,
                        nombreOferta,
                        OfertaId: ofertaId,
                        modificadores: [],
                        Subtotal: cantidadAVender * precioFinal,
                    },
                ];
            }
        });
    };

    const eliminarItem = (index: number) => {
        setItems(items.filter((_, i) => i !== index));
    };

    const subtotalUSD = useMemo(() => items.reduce((acc, el) => acc + el.Subtotal, 0), [items]);
    const totalUSD = useMemo(() => Math.max(0, subtotalUSD - descuentoUSD), [subtotalUSD, descuentoUSD]);

    useEffect(() => {
        if (subtotalUSD > 0 && descuentoPorcentaje > 0) {
            setDescuentoUSD(Number(((subtotalUSD * descuentoPorcentaje) / 100).toFixed(2)));
        } else if (subtotalUSD === 0) {
            setDescuentoUSD(0);
            setDescuentoPorcentaje(0);
            setAdminAutorizador(null);
            setAdminClaveAutorizacion('');
        }
    }, [subtotalUSD, descuentoPorcentaje]);

    const quitarDescuento = () => {
        setDescuentoPorcentaje(0);
        setDescuentoUSD(0);
        setAdminAutorizador(null);
        setAdminClaveAutorizacion('');
    };

    const equivalentes = useMemo(
        () => ({
            cop: totalUSD * tasas.COP,
            ves: totalUSD * tasas.VES,
            brl: totalUSD * tasas.BRL,
        }),
        [totalUSD, tasas]
    );

    const resumenPagos = useMemo(() => {
        let cobros = 0;
        for (const p of pagos) {
            const m = toNum(p.monto);
            const u = montoAUsd(m, p.moneda, tasas);
            cobros += u;
        }
        const diffVuelto = cobros - totalUSD;
        // Solo considerar vuelto si la diferencia a favor del cliente es de al menos 1 centavo (0.01 USD)
        const vueltoUsd = diffVuelto >= 0.009 ? Number(diffVuelto.toFixed(2)) : 0;
        const neto = cobros - vueltoUsd;
        return { cobros, vueltos: vueltoUsd, neto };
    }, [pagos, tasas, totalUSD]);

    const cobrosUSD = resumenPagos.cobros;
    const faltanteUSD = Math.max(0, totalUSD - cobrosUSD);
    const vueltoUSD = resumenPagos.vueltos;
    const porcentajeCubierto = totalUSD > 0 ? Math.min(100, Math.round((cobrosUSD / totalUSD) * 100)) : 0;

    // Cálculo especial para los recuadros de cobro exacto:
    // Excluye la fila que el cajero está escribiendo activamente para que el monto no se descuente
    // en tiempo real con cada tecla, manteniéndose fijo hasta completar o desenfocar el campo.
    const resumenPagosParaRecuadros = useMemo(() => {
        let cobros = 0;
        for (const p of pagos) {
            if (filaEditandoKey && p.key === filaEditandoKey) {
                continue;
            }
            const m = toNum(p.monto);
            const u = montoAUsd(m, p.moneda, tasas);
            cobros += u;
        }
        return { cobros };
    }, [pagos, tasas, totalUSD, filaEditandoKey]);

    const faltanteParaRecuadrosUSD = Math.max(0, totalUSD - resumenPagosParaRecuadros.cobros);

    const filaActiva = useMemo(() => {
        if (filaActivaKey) {
            const found = pagos.find((p) => p.key === filaActivaKey);
            if (found) return found;
        }
        return pagos.length > 0 ? pagos[pagos.length - 1] : null;
    }, [pagos, filaActivaKey]);

    const formaActivaVal = filaActiva?.formaPago;
    const labelActivoVES = (formaActivaVal && FORMA_LABEL_SHORT[formaActivaVal] && ['PAGO_MOVIL', 'TRANSFERENCIA', 'BIOPAGO', 'TARJETA_DEBITO', 'TARJETA_CREDITO'].includes(formaActivaVal))
        ? FORMA_LABEL_SHORT[formaActivaVal]
        : null;

    const labelActivoUSD = (formaActivaVal && FORMA_LABEL_SHORT[formaActivaVal] && ['ZELLE', 'BINANCE', 'CASHEA', 'TARJETA_DEBITO', 'TARJETA_CREDITO'].includes(formaActivaVal))
        ? FORMA_LABEL_SHORT[formaActivaVal]
        : null;

    const labelActivoCOP = (formaActivaVal && FORMA_LABEL_SHORT[formaActivaVal] && ['NEKI'].includes(formaActivaVal))
        ? FORMA_LABEL_SHORT[formaActivaVal]
        : null;

    const formasPagoDisponibles = useMemo(() => {
        return FORMAS_PAGO_OPTIONS.filter((f) => {
            if (f.value === 'TARJETA_DEBITO' || f.value === 'TARJETA_CREDITO' || f.value === 'TRANSFERENCIA') {
                return true;
            }
            const sug = monedaSugeridaParaForma(f.value);
            return isMonedaActiva(sug);
        });
    }, [monedasActivas, isMonedaActiva]);

    const cobrarRestanteEnMoneda = (monedaTarget: MonedaTipo) => {
        const faltanteRefUSD = faltanteParaRecuadrosUSD > 0.001 ? faltanteParaRecuadrosUSD : faltanteUSD;
        if (faltanteRefUSD <= 0.001) return;

        let montoCalculado = '';
        if (monedaTarget === 'USD') {
            montoCalculado = faltanteRefUSD.toFixed(2);
        } else if (monedaTarget === 'VES') {
            montoCalculado = (faltanteRefUSD * tasas.VES).toFixed(2);
        } else if (monedaTarget === 'COP') {
            montoCalculado = Math.round(faltanteRefUSD * tasas.COP).toFixed(0);
        } else if (monedaTarget === 'BRL') {
            montoCalculado = (faltanteRefUSD * tasas.BRL).toFixed(2);
        }

        setPagos((prev) => {
            if (prev.length === 0) {
                const formaFinal = resolverFormaPagoParaMoneda(undefined, monedaTarget);
                return [{
                    key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                    formaPago: formaFinal,
                    moneda: monedaTarget,
                    monto: montoCalculado,
                    esVuelto: false,
                }];
            }

            const list = [...prev];
            let targetIdx = -1;
            if (filaActivaKey) {
                targetIdx = list.findIndex((p) => p.key === filaActivaKey);
            }
            if (targetIdx === -1) {
                targetIdx = list.length - 1;
            }

            const targetRow = list[targetIdx];
            const esSobrescribible = !targetRow.monto || toNum(targetRow.monto) === 0 || targetRow.key === filaEditandoKey;

            if (esSobrescribible) {
                const formaFinal = resolverFormaPagoParaMoneda(targetRow.formaPago, monedaTarget);
                list[targetIdx] = {
                    ...targetRow,
                    formaPago: formaFinal,
                    moneda: monedaTarget,
                    monto: montoCalculado,
                };
                return list;
            }

            const formaFinal = resolverFormaPagoParaMoneda(undefined, monedaTarget);
            list.push({
                key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                formaPago: formaFinal,
                moneda: monedaTarget,
                monto: montoCalculado,
                esVuelto: false,
            });
            return list;
        });

        setFilaEditandoKey(null);
    };

    const actualizarLineaPago = (key: string, patch: Partial<PagoLine>) => {
        setPagos((prev) =>
            prev.map((row) => {
                if (row.key !== key) return row;
                const next = { ...row, ...patch };
                if (patch.formaPago !== undefined && patch.moneda === undefined) {
                    next.moneda = monedaSugeridaParaForma(patch.formaPago);
                }
                return next;
            })
        );
    };

    useEffect(() => {
        if (monedaDefecto) {
            let forma = 'EFECTIVO_USD';
            let mon = 'USD';
            if (monedaDefecto === 'COP') { forma = 'EFECTIVO_COP'; mon = 'COP'; }
            else if (monedaDefecto === 'VES') { forma = 'EFECTIVO_BS'; mon = 'VES'; }
            else if (monedaDefecto === 'BRL') { forma = 'PIX'; mon = 'BRL'; }

            setPagos(prev => {
                if (prev.length === 1 && !prev[0].monto) {
                    return [{ ...prev[0], formaPago: forma, moneda: mon }];
                }
                return prev;
            });
        }
    }, [monedaDefecto]);

    const llenarCobroTotal = () => {
        setPagos((prev) => {
            let list = [...prev];
            let forma = 'EFECTIVO_USD';
            let mon = 'USD';
            let montoVal = totalUSD.toFixed(2);

            if (monedaDefecto === 'COP') {
                forma = 'EFECTIVO_COP';
                mon = 'COP';
                montoVal = Math.round(totalUSD * tasas.COP).toFixed(0);
            } else if (monedaDefecto === 'VES') {
                forma = 'EFECTIVO_BS';
                mon = 'VES';
                montoVal = (totalUSD * tasas.VES).toFixed(2);
            } else if (monedaDefecto === 'BRL') {
                forma = 'PIX';
                mon = 'BRL';
                montoVal = (totalUSD * tasas.BRL).toFixed(2);
            }

            if (list.length === 0) {
                list.push({
                    key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                    formaPago: forma,
                    moneda: mon,
                    monto: montoVal,
                    esVuelto: false
                });
            }
            const firstKey = list[0].key;
            return list.map((row) =>
                row.key === firstKey
                    ? {
                        ...row,
                        formaPago: forma,
                        moneda: mon,
                        monto: totalUSD > 0 ? montoVal : '',
                    }
                    : row
            );
        });
    };

    const finalizarVenta = async () => {
        if (items.length === 0) {
            toast.warning('El carrito de compras está vacío.', 'Carrito Vacío');
            return;
        }
        if (!cliente.Nombre || !cliente.Cedula) {
            toast.warning('Complete los datos del cliente (Nombre y Cédula).', 'Cliente Requerido');
            return;
        }

        const pagosPayload = pagos
            .map((p) => ({
                formaPago: p.formaPago,
                moneda: p.moneda,
                monto: toNum(p.monto),
                esVuelto: false,
            }))
            .filter((p) => p.monto > 0);

        if (resumenPagos.vueltos >= 0.01) {
            pagosPayload.push({
                formaPago: 'EFECTIVO_USD',
                moneda: 'USD',
                monto: Number(resumenPagos.vueltos.toFixed(2)),
                esVuelto: true,
            });
        }

        if (pagosPayload.length === 0) {
            toast.warning('Agregue al menos un cobro con monto mayor a cero.', 'Cobros Requeridos');
            return;
        }

        if (totalUSD > 0 && resumenPagos.cobros < totalUSD - 0.051) {
            const ok = await showConfirm({
                title: 'Cobro Incompleto',
                message: `Los cobros (${resumenPagos.cobros.toFixed(2)} USD) no cubren el total de la venta (${totalUSD.toFixed(2)} USD).\n\n¿Desea procesar la venta de todos modos?`,
                variant: 'warning',
                confirmText: 'Procesar de Todos Modos',
                cancelText: 'Volver a Cobros',
            });
            if (!ok) return;
        }

        try {
            const resCorrelativo = await api.get('/ventas/correlativo');
            const numeroFactura = resCorrelativo.data.correlativo;

            const payload = {
                items: items,
                clienteId: cliente.Id,
                numeroFactura: numeroFactura,
                almacenId: 4,
                cliente: cliente,
                tasas: { COP: tasas.COP, VES: tasas.VES, BRL: tasas.BRL },
                pagos: pagosPayload,
                descuentoPorcentaje: descuentoUSD > 0 ? descuentoPorcentaje : 0,
                descuentoUSD: descuentoUSD > 0 ? descuentoUSD : 0,
                adminAutorizoId: descuentoUSD > 0 ? (adminAutorizador?.id || null) : null,
                adminClave: descuentoUSD > 0 ? (adminClaveAutorizacion || null) : null,
            };

            await api.post('/ventas', payload);
            if (suspendidaActivaId) {
                await api.put(`/ventas/suspendidas/${suspendidaActivaId}/procesada`).catch(() => {});
                setSuspendidaActivaId(null);
                cargarVentasSuspendidas();
            }
            localStorage.removeItem(draftKey);
            setBorradorRestaurado(false);
            await reloadCurrencyConfig();

            setVentaParaTicket({
                numeroFactura,
                fecha: new Date().toISOString(),
                items: items,
                subtotalUSD,
                descuentoUSD,
                descuentoPorcentaje,
                total: totalUSD,
                totalUSD,
                tasas: { ...tasas },
                pagos: pagosPayload,
                vueltoUSD: resumenPagos.vueltos,
                cobrosUSD: resumenPagos.cobros,
                monedasActivas,
                monedaDefecto,
                monedaTicket,
                clienteNombre: cliente.Nombre,
                clienteCedula: cliente.Cedula,
                clienteDireccion: cliente.Sector,
                clienteTelefono: cliente.Telefono,
                formato: formatoTicket,
            });

            toast.success(`Venta ${numeroFactura} registrada con éxito.`, 'Facturación');

            setTimeout(() => {
                handlePrint();
                setItems([]);
                setDescuentoPorcentaje(0);
                setDescuentoUSD(0);
                setAdminAutorizador(null);
                setAdminClaveAutorizacion('');
                setCliente({
                    Id: 1,
                    Nombre: '',
                    Cedula: '',
                    Telefono: '',
                    Sector: '',
                });
                setPagos([nuevaLineaPago(false)]);
                setVentaParaTicket(null);
            }, 500);
        } catch (error: any) {
            const msg = error.response?.data?.mensaje || error.response?.data?.error || 'Error al guardar';
            toast.error(msg, 'Error en Venta');
        }
    };

  return (
    <div className="space-y-6">
      {/* HEADER BREADCRUMB */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <ShoppingCart size={24} className="text-indigo-600" />
            Cotización Express / Punto de Venta
          </h1>
          <p className="text-xs text-slate-400 font-medium">Gestión de facturación rápida y cobro multimoneda</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={suspenderVentaActual}
            disabled={items.length === 0}
            className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
            title="Guardar esta factura/cotización en espera para continuarla luego"
          >
            <PauseCircle size={15} />
            Suspender / Guardar
          </button>

          <button
            type="button"
            onClick={() => {
              cargarVentasSuspendidas();
              setModalSuspendidasOpen(true);
            }}
            className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            title="Ver facturas o cotizaciones guardadas en espera"
          >
            <Clock size={15} />
            En Espera ({ventasSuspendidas.length})
          </button>

          {/* Selector de Formato de Ticket */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
            <Printer size={15} className="text-slate-500 ml-1" />
            <span className="text-[11px] font-bold text-slate-500 uppercase mr-1">Ticket:</span>
            <button
              type="button"
              onClick={() => guardarFormatoTicket('80mm')}
              className={`px-2.5 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                formatoTicket === '80mm'
                  ? 'bg-indigo-600 text-white font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 font-semibold'
              }`}
              title="Configurar impresora térmica estándar de 80 mm"
            >
              80 mm
            </button>
            <button
              type="button"
              onClick={() => guardarFormatoTicket('58mm')}
              className={`px-2.5 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                formatoTicket === '58mm'
                  ? 'bg-indigo-600 text-white font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 font-semibold'
              }`}
              title="Configurar mini impresora térmica compacta de 58 mm"
            >
              58 mm
            </button>
          </div>

          {sesionAbierta && (
            <button
              onClick={() => setShowModalCierre(true)}
              className="btn-soft-danger px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Cerrar Turno (ID: {sesionCajaId})
            </button>
          )}
        </div>
      </div>

      {borradorRestaurado && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 text-xs font-semibold">
          <span>
            ⚡ Se restauró automáticamente la factura que tenías en curso antes de salir o perder conexión.
          </span>
          <button
            type="button"
            onClick={() => {
              setItems([]);
              setCliente({ Id: 1, Nombre: '', Cedula: '', Telefono: '', Sector: '' });
              setPagos([nuevaLineaPago(false)]);
              setSuspendidaActivaId(null);
              setBorradorRestaurado(false);
              localStorage.removeItem(draftKey);
            }}
            className="px-2.5 py-1 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
          >
            Limpiar Carrito
          </button>
        </div>
      )}

      <div className="bg-white shadow-xl rounded-2xl overflow-hidden border border-slate-200/80">
        <div className="bg-gradient-to-br from-[#151529] via-[#1c1c38] to-[#25254d] p-6 text-white border-b border-[#2d2d56]">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
            <h2 className="text-base font-bold text-slate-200 flex items-center gap-2">
              <Coins size={18} className="text-indigo-400" /> Tasas de Cambio del Día
            </h2>

            <div className="flex flex-wrap items-center gap-3 bg-white/5 p-3 rounded-xl border border-white/10 w-full lg:w-auto">
              {isMonedaActiva('COP') && (
                <div className="flex flex-col min-w-[110px]">
                  <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                    1 USD = COP {!esAdmin && <Lock size={10} className="text-slate-500" title="Solo lectura" />}
                  </span>
                  {esAdmin ? (
                    <NumericInput
                      className="bg-slate-900/80 rounded-lg p-1.5 text-xs font-mono text-white outline-none border border-white/10 focus:border-indigo-400"
                      value={tasas.COP}
                      onChange={(e) => setTasas({ ...tasas, COP: Number(e.target.value) })}
                    />
                  ) : (
                    <div className="bg-slate-900/70 rounded-lg px-2.5 py-1.5 text-xs font-mono text-emerald-400 font-bold border border-white/5 select-none shadow-inner" title="Tasa oficial del sistema (Informativa)">
                      COP$ {Number(tasas.COP).toLocaleString('es-CO')}
                    </div>
                  )}
                </div>
              )}
              {isMonedaActiva('VES') && (
                <div className="flex flex-col min-w-[110px]">
                  <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                    1 USD = Bs {!esAdmin && <Lock size={10} className="text-slate-500" title="Solo lectura" />}
                  </span>
                  {esAdmin ? (
                    <NumericInput
                      className="bg-slate-900/80 rounded-lg p-1.5 text-xs font-mono text-white outline-none border border-white/10 focus:border-indigo-400"
                      value={tasas.VES}
                      onChange={(e) => setTasas({ ...tasas, VES: Number(e.target.value) })}
                    />
                  ) : (
                    <div className="bg-slate-900/70 rounded-lg px-2.5 py-1.5 text-xs font-mono text-emerald-400 font-bold border border-white/5 select-none shadow-inner" title="Tasa oficial del sistema (Informativa)">
                      Bs. {Number(tasas.VES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  )}
                </div>
              )}
              {isMonedaActiva('BRL') && (
                <div className="flex flex-col min-w-[110px]">
                  <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                    1 USD = BRL {!esAdmin && <Lock size={10} className="text-slate-500" title="Solo lectura" />}
                  </span>
                  {esAdmin ? (
                    <NumericInput
                      className="bg-slate-900/80 rounded-lg p-1.5 text-xs font-mono text-white outline-none border border-white/10 focus:border-indigo-400"
                      value={tasas.BRL}
                      onChange={(e) => setTasas({ ...tasas, BRL: Number(e.target.value) })}
                    />
                  ) : (
                    <div className="bg-slate-900/70 rounded-lg px-2.5 py-1.5 text-xs font-mono text-emerald-400 font-bold border border-white/5 select-none shadow-inner" title="Tasa oficial del sistema (Informativa)">
                      R$ {Number(tasas.BRL).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  )}
                </div>
              )}

              {/* Botón para fijar tasa solo para administradores si la modificó */}
              {esAdmin && (tasas.VES !== tasaVES || tasas.COP !== tasaCOP || tasas.BRL !== (tasaBRL || 5.5)) && (
                <button
                  type="button"
                  onClick={async () => {
                    await actualizarTasas(
                      { VES: tasas.VES, COP: tasas.COP, BRL: tasas.BRL },
                      'VENTAS',
                      'Fijada manualmente en pantalla de ventas'
                    );
                    toast.success('Tasa guardada permanentemente como activa.', 'Tasas de Cambio');
                  }}
                  className="px-2.5 py-1.5 self-end bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-lg shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                  title="Fijar como tasa activa en todo el sistema"
                >
                  <Save size={13} />
                  <span>Fijar</span>
                </button>
              )}

              {/* Botón para ver historial de tasas */}
              <button
                type="button"
                onClick={() => setModalHistorialOpen(true)}
                className="px-2.5 py-1.5 self-end bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                title={esAdmin ? "Ver y ajustar historial de tasas" : "Ver historial de tasas de cambio (Informativo)"}
              >
                <History size={13} className="text-indigo-400" />
                <span>Historial</span>
              </button>

              {!isMonedaActiva('COP') && !isMonedaActiva('VES') && !isMonedaActiva('BRL') && (
                <div className="text-xs text-slate-300 font-bold py-1 px-2 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  Solo USD activo (moneda base)
                </div>
              )}
            </div>
          </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <p className="text-xs text-slate-400">
                            Precios de artículos y totales se muestran por defecto en <span className="text-green-400 font-bold">{monedaDefecto}</span>. Las tasas
                            sirven para cobrar/vueltos en otras monedas y para el cuadre de caja.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setBusquedaCliente('');
                                setModalClientesOpen(true);
                            }}
                            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer shrink-0"
                            title="Buscar y seleccionar un cliente ya registrado por nombre, cédula o teléfono"
                        >
                            <Search size={14} />
                            Buscar Cliente Registrado
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                                <CreditCard size={12} /> Cédula / RIF
                            </label>
                            <div className="relative">
                                <input
                                    type="text"
                                    className="w-full bg-slate-700 border-none rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 text-white font-mono"
                                    placeholder="V-000000"
                                    value={cliente.Cedula}
                                    onChange={(e) => setCliente({ ...cliente, Cedula: e.target.value })}
                                    onBlur={(e) => buscarCliente(e.target.value)}
                                />
                                <Search className="absolute right-3 top-3 text-slate-500" size={16} />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                                <User size={12} /> Nombre del Cliente
                            </label>
                            <input
                                type="text"
                                className="w-full bg-slate-700 border-none rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 text-white"
                                placeholder="Nombre completo"
                                value={cliente.Nombre}
                                onChange={(e) => setCliente({ ...cliente, Nombre: e.target.value })}
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                                <Phone size={12} /> Teléfono
                            </label>
                            <input
                                type="text"
                                className="w-full bg-slate-700 border-none rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 text-white"
                                placeholder="04xx-xxxxxxx"
                                value={cliente.Telefono}
                                onChange={(e) => setCliente({ ...cliente, Telefono: e.target.value })}
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                                <MapPin size={12} /> Dirección / Sector
                            </label>
                            <input
                                type="text"
                                className="w-full bg-slate-700 border-none rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 text-white"
                                placeholder="Ubicación"
                                value={cliente.Sector}
                                onChange={(e) => setCliente({ ...cliente, Sector: e.target.value })}
                            />
                        </div>
                    </div>
                </div>

                <div className="p-8">
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="mb-6 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl flex items-center gap-2 transition-all shadow-lg hover:scale-105"
                    >
                        <Plus size={20} /> Añadir Producto
                    </button>

                    <div className="border border-gray-100 rounded-2xl overflow-hidden shadow-sm bg-white">
                        <table className="w-full text-left">
                            <thead className="bg-gray-50 text-gray-400 text-[10px] uppercase tracking-wider font-black">
                                <tr>
                                    <th className="p-4">Producto</th>
                                    <th className="p-4 text-center">Cant.</th>
                                    <th className="p-4 text-right">P. unit. ({monedaDefecto})</th>
                                    <th className="p-4 text-right">Subtotal ({monedaDefecto})</th>
                                    <th className="p-4 text-center">Acción</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {items.map((item, index) => (
                                    <tr key={index} className="hover:bg-blue-50/50 transition-colors">
                                        <td className="p-4 font-bold text-slate-700">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span>{item.Nombre}</span>
                                                {item.TipoArticulo === 'PREPARADO' && (
                                                    <span className="text-[9px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-extrabold border border-amber-200 uppercase">
                                                        Receta / Escandallo
                                                    </span>
                                                )}
                                                {item.esOferta && (
                                                    <span
                                                        className="inline-flex items-center gap-1 text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-black border border-red-200"
                                                        title={item.nombreOferta || 'Oferta Promocional'}
                                                    >
                                                        <Sparkles size={11} className="text-red-500" />
                                                        {item.porcentajeOferta}% OFF
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setItemModificadorIdx(itemModificadorIdx === index ? null : index)}
                                                    className="text-[10px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-lg font-bold transition-colors cursor-pointer"
                                                    title="Elegir sabores de helado, leche o toppings que descuentan del inventario"
                                                >
                                                    + Sabores / Toppings ({(item.modificadores || []).length})
                                                </button>
                                            </div>
                                            {Array.isArray(item.modificadores) && item.modificadores.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5 mt-1.5">
                                                    {item.modificadores.map((mod: any, mIdx: number) => (
                                                        <span
                                                            key={mIdx}
                                                            className="inline-flex items-center gap-1 text-[10px] bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-md font-semibold"
                                                        >
                                                            🍨 {mod.nombre}: {mod.cantidad} {mod.unidad} (por und)
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setItems(prev => prev.map((it, idx) => idx === index ? {
                                                                        ...it,
                                                                        modificadores: (it.modificadores || []).filter((_: any, i: number) => i !== mIdx)
                                                                    } : it));
                                                                }}
                                                                className="text-rose-500 hover:text-rose-700 font-black ml-1"
                                                            >
                                                                ×
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                            {itemModificadorIdx === index && (
                                                <div className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-end gap-2">
                                                    <div className="flex-1 min-w-[180px]">
                                                        <label className="block text-[9px] font-black text-slate-500 uppercase mb-0.5">
                                                            Sabor de Helado / Topping / Insumo a Descontar
                                                        </label>
                                                        <select
                                                            value={insumoModSelId}
                                                            onChange={e => setInsumoModSelId(Number(e.target.value))}
                                                            className="w-full p-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700"
                                                        >
                                                            {modificadoresDisponibles.map((m: any) => (
                                                                <option key={m.Id} value={m.Id}>
                                                                    {m.Nombre} (Stock: {Number(m.Existencia || 0).toFixed(1)} {m.UnidadMedida || 'und'})
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="w-24">
                                                        <label className="block text-[9px] font-black text-slate-500 uppercase mb-0.5">
                                                            Cant. x Und
                                                        </label>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            min="0.01"
                                                            value={cantModSel}
                                                            onChange={e => setCantModSel(Number(e.target.value))}
                                                            className="w-full p-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800"
                                                        />
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const ins = modificadoresDisponibles.find((m: any) => Number(m.Id) === Number(insumoModSelId));
                                                            if (!ins || cantModSel <= 0) return;
                                                            setItems(prev => prev.map((it, idx) => idx === index ? {
                                                                ...it,
                                                                modificadores: [
                                                                    ...(it.modificadores || []),
                                                                    {
                                                                        insumoId: Number(ins.Id),
                                                                        nombre: ins.Nombre,
                                                                        cantidad: Number(cantModSel),
                                                                        unidad: ins.UnidadMedida || 'g'
                                                                    }
                                                                ]
                                                            } : it));
                                                        }}
                                                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                                                    >
                                                        Añadir Sabor/Topping
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-4 text-center font-mono font-bold">{item.Cantidad}</td>
                                        <td className="p-4 text-right text-gray-500 font-mono font-bold">
                                            {item.esOferta && item.PrecioOriginal && (
                                                <div className="line-through text-[11px] text-slate-400">
                                                    {formatPrecio(item.PrecioOriginal)}
                                                </div>
                                            )}
                                            <div className={item.esOferta ? 'text-red-600 font-black' : ''}>
                                                {formatPrecio(item.PrecioUnitario)}
                                            </div>
                                            {monedaDefecto !== 'VES' && isMonedaActiva('VES') && tasas.VES > 0 && (
                                                <div className="text-[11px] text-blue-600 font-semibold font-mono">
                                                    ≈ Bs. {(Number(item.PrecioUnitario) * tasas.VES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-4 text-right font-black text-slate-700 font-mono">
                                            <div>{formatPrecio(item.Subtotal)}</div>
                                            {monedaDefecto !== 'VES' && isMonedaActiva('VES') && tasas.VES > 0 && (
                                                <div className="text-[11px] text-blue-600 font-bold font-mono">
                                                    ≈ Bs. {(Number(item.Subtotal) * tasas.VES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-4 text-center">
                                            <button onClick={() => eliminarItem(index)} className="text-red-400 hover:text-red-600 p-2">
                                                <Trash2 size={18} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="px-8 pb-4">
                    <div className="border border-amber-100 bg-amber-50/50 rounded-2xl p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-sm font-black text-amber-900 uppercase tracking-wide flex items-center gap-2">
                                <Banknote size={18} /> Cobros recibidos
                            </h2>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => setModalDescuentoOpen(true)}
                                    className={`text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-all shadow-xs ${
                                        descuentoUSD > 0
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    }`}
                                    title="Otorgar porcentaje de descuento en dólares autorizado por administrador"
                                >
                                    <Percent size={14} />
                                    {descuentoUSD > 0
                                        ? `Descuento: -${formatPrecio(descuentoUSD)} (${descuentoPorcentaje}%)`
                                        : 'Descuento USD (Admin)'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const nueva = nuevaLineaPago(false);
                                        setFilaActivaKey(nueva.key);
                                        setPagos((p) => [...p, nueva]);
                                    }}
                                    className="text-xs font-bold bg-amber-600 text-white px-3 py-2 rounded-lg hover:bg-amber-700"
                                >
                                    + Agregar forma de pago
                                </button>
                                <button
                                    type="button"
                                    onClick={llenarCobroTotal}
                                    className="text-xs font-bold border border-amber-300 text-amber-900 px-3 py-2 rounded-lg hover:bg-amber-100"
                                >
                                    Llenar total en {monedaDefecto}
                                </button>
                            </div>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-amber-100 bg-white">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-amber-100/60 text-[10px] uppercase font-black text-amber-900">
                                    <tr>
                                        <th className="p-3">Forma de Pago</th>
                                        <th className="p-3">Moneda</th>
                                        <th className="p-3 text-right">Monto</th>
                                        <th className="p-3 text-right">≈ USD</th>
                                        <th className="p-3 w-10"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {pagos.map((row) => {
                                        const esFilaActiva = (filaActiva?.key === row.key);
                                        return (
                                            <tr
                                                key={row.key}
                                                onClick={() => setFilaActivaKey(row.key)}
                                                className={`transition-colors cursor-pointer ${
                                                    esFilaActiva ? 'bg-amber-50/70' : 'hover:bg-slate-50/60'
                                                }`}
                                            >
                                                <td className="p-3">
                                                    <select
                                                        className="w-full border rounded-lg p-2 text-xs font-mono font-semibold text-slate-800 focus:ring-2 focus:ring-amber-400"
                                                        value={row.formaPago}
                                                        onFocus={() => setFilaActivaKey(row.key)}
                                                        onChange={(e) => {
                                                            setFilaActivaKey(row.key);
                                                            actualizarLineaPago(row.key, { formaPago: e.target.value });
                                                        }}
                                                    >
                                                        {formasPagoDisponibles.map((o) => (
                                                            <option key={o.value} value={o.value}>
                                                                {o.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="p-3">
                                                    <select
                                                        className="w-full border rounded-lg p-2 text-xs font-mono font-bold text-slate-800 focus:ring-2 focus:ring-amber-400"
                                                        value={row.moneda}
                                                        onFocus={() => setFilaActivaKey(row.key)}
                                                        onChange={(e) => {
                                                            setFilaActivaKey(row.key);
                                                            actualizarLineaPago(row.key, { moneda: e.target.value });
                                                        }}
                                                    >
                                                        {monedasActivas.map((m) => (
                                                            <option key={m} value={m}>
                                                                {m === 'VES' ? 'VES (Bs)' : m}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="p-3 text-right">
                                                    <NumericInput
                                                        className="w-28 border rounded-lg p-2 text-right font-mono text-xs ml-auto block focus:ring-2 focus:ring-amber-400"
                                                        placeholder="0"
                                                        value={row.monto}
                                                        onFocus={() => {
                                                            setFilaActivaKey(row.key);
                                                            setFilaEditandoKey(row.key);
                                                        }}
                                                        onBlur={() => {
                                                            setFilaEditandoKey(null);
                                                        }}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                (e.target as HTMLInputElement).blur();
                                                            }
                                                        }}
                                                        onChange={(e) => actualizarLineaPago(row.key, { monto: e.target.value })}
                                                    />
                                                </td>
                                                <td className="p-3 text-right font-mono text-xs text-slate-600">
                                                    {montoAUsd(toNum(row.monto), row.moneda, tasas).toFixed(4)}
                                                </td>
                                                <td className="p-3 text-center">
                                                    <button
                                                        type="button"
                                                        className="text-red-500 hover:text-red-700 p-1 rounded-md hover:bg-red-50"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (filaEditandoKey === row.key) setFilaEditandoKey(null);
                                                            if (filaActivaKey === row.key) setFilaActivaKey(null);
                                                            setPagos((p) => p.filter((x) => x.key !== row.key));
                                                        }}
                                                        title="Quitar línea"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex flex-col gap-4">
                            <div className="flex flex-wrap gap-6 text-sm font-mono items-center">
                                <span>
                                    Total Recibido: <strong className="text-emerald-700 font-bold">{formatPrecio(cobrosUSD)}</strong>
                                </span>
                                {descuentoUSD > 0 ? (
                                    <>
                                        <span>
                                            Subtotal: <strong className="text-slate-500 font-bold">{formatPrecio(subtotalUSD)}</strong>
                                        </span>
                                        <span className="text-emerald-800 font-bold bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-lg flex items-center gap-1.5 shadow-2xs">
                                            <span>Desc. {descuentoPorcentaje}%: -{formatPrecio(descuentoUSD)}</span>
                                            {adminAutorizador && (
                                                <span className="text-[10px] text-emerald-700 font-semibold">
                                                    (Autorizado por {adminAutorizador.usuario.toUpperCase()})
                                                </span>
                                            )}
                                            <button
                                                type="button"
                                                onClick={quitarDescuento}
                                                className="ml-1 text-red-500 hover:text-red-700 font-black text-sm hover:scale-110 transition-transform"
                                                title="Quitar descuento aplicado"
                                            >
                                                ✕
                                            </button>
                                        </span>
                                        <span>
                                            Total Venta: <strong className="text-slate-900 font-bold text-base">{formatPrecio(totalUSD)}</strong>
                                        </span>
                                    </>
                                ) : (
                                    <span>
                                        Total Venta: <strong className="text-slate-900 font-bold">{formatPrecio(totalUSD)}</strong>
                                    </span>
                                )}
                                {totalUSD > 0 && faltanteUSD > 0.005 && (
                                    <span className="text-amber-800 font-bold bg-amber-100 border border-amber-300 px-3 py-1 rounded-lg">
                                        FALTA POR PAGAR: {formatPrecio(faltanteUSD)} ({porcentajeCubierto}% cubierto)
                                    </span>
                                )}
                                {vueltoUSD > 0.005 && (
                                    <span className="text-emerald-800 font-bold bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-lg">
                                        VUELTO AL CLIENTE: {formatPrecio(vueltoUSD)}
                                    </span>
                                )}
                                {totalUSD > 0 && Math.abs(faltanteUSD) <= 0.005 && (
                                    <span className="text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                                        ✓ TOTAL CUBIERTO AL 100%
                                    </span>
                                )}
                            </div>

                            {/* PANEL RESTANTE QUE DEBE PAGAR EL CLIENTE EN CADA MONEDA ACTIVA */}
                            {totalUSD > 0 && (faltanteUSD > 0.005 || faltanteParaRecuadrosUSD > 0.005) && (
                                <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-300/80 rounded-2xl p-4 shadow-xs space-y-3 animate-fadeIn">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 pb-2.5">
                                        <div>
                                            <p className="text-xs font-black text-amber-950 uppercase tracking-wider flex items-center gap-2">
                                                <Banknote size={16} className="text-amber-700" />
                                                Restante por pagar en monedas activas (Cobro Exacto):
                                            </p>
                                            <p className="text-[11px] text-amber-800 font-medium">
                                                Dile al cliente cuánto le falta en cualquiera de tus monedas activas o haz clic para agregarlo al cobro:
                                            </p>
                                        </div>
                                        <span className="text-xs font-black text-amber-900 bg-amber-200/90 px-3 py-1 rounded-lg font-mono">
                                            Pendiente: ${faltanteParaRecuadrosUSD.toFixed(2)} USD
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                        {isMonedaActiva('USD') && (
                                            <div className="bg-white rounded-xl p-3 border border-amber-200 shadow-xs flex flex-col justify-between hover:border-amber-400 transition-colors">
                                                <div>
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-black text-slate-500 uppercase">Dólares (USD)</span>
                                                        <span className="text-xs font-black text-indigo-600">$</span>
                                                    </div>
                                                    <p className="font-mono font-black text-lg text-slate-900 mt-1">
                                                        ${faltanteParaRecuadrosUSD.toFixed(2)}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => cobrarRestanteEnMoneda('USD')}
                                                    className="mt-2.5 w-full py-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] rounded-lg transition-colors border border-indigo-200/60"
                                                >
                                                    + Cobrar exacto USD {labelActivoUSD ? `(${labelActivoUSD})` : ''}
                                                </button>
                                            </div>
                                        )}

                                        {isMonedaActiva('VES') && (
                                            <div className="bg-white rounded-xl p-3 border border-amber-200 shadow-xs flex flex-col justify-between hover:border-amber-400 transition-colors">
                                                <div>
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-black text-slate-500 uppercase">Bolívares (VES / Bs)</span>
                                                        <span className="text-xs font-black text-emerald-600">Bs.</span>
                                                    </div>
                                                    <p className="font-mono font-black text-lg text-slate-900 mt-1">
                                                        Bs. {(faltanteParaRecuadrosUSD * tasas.VES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </p>
                                                    <span className="text-[10px] text-slate-400 font-mono">Tasa: {tasas.VES}</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => cobrarRestanteEnMoneda('VES')}
                                                    className="mt-2.5 w-full py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] rounded-lg transition-colors border border-emerald-200/60"
                                                >
                                                    + Cobrar exacto Bs {labelActivoVES ? `(${labelActivoVES})` : ''}
                                                </button>
                                            </div>
                                        )}

                                        {isMonedaActiva('COP') && (
                                            <div className="bg-white rounded-xl p-3 border border-amber-200 shadow-xs flex flex-col justify-between hover:border-amber-400 transition-colors">
                                                <div>
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-black text-slate-500 uppercase">Pesos (COP)</span>
                                                        <span className="text-xs font-black text-blue-600">COP$</span>
                                                    </div>
                                                    <p className="font-mono font-black text-lg text-slate-900 mt-1">
                                                        {Math.round(faltanteParaRecuadrosUSD * tasas.COP).toLocaleString('es-CO')} COP
                                                    </p>
                                                    <span className="text-[10px] text-slate-400 font-mono">Tasa: {tasas.COP}</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => cobrarRestanteEnMoneda('COP')}
                                                    className="mt-2.5 w-full py-1.5 px-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] rounded-lg transition-colors border border-blue-200/60"
                                                >
                                                    + Cobrar exacto COP {labelActivoCOP ? `(${labelActivoCOP})` : ''}
                                                </button>
                                            </div>
                                        )}

                                        {isMonedaActiva('BRL') && (
                                            <div className="bg-white rounded-xl p-3 border border-amber-200 shadow-xs flex flex-col justify-between hover:border-amber-400 transition-colors">
                                                <div>
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-black text-slate-400 uppercase">Reales (BRL)</span>
                                                        <span className="text-xs font-black text-teal-600">R$</span>
                                                    </div>
                                                    <p className="font-mono font-black text-lg text-slate-900 mt-1">
                                                        R$ {(faltanteParaRecuadrosUSD * tasas.BRL).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </p>
                                                    <span className="text-[10px] text-slate-400 font-mono">Tasa: {tasas.BRL}</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => cobrarRestanteEnMoneda('BRL')}
                                                    className="mt-2.5 w-full py-1.5 px-2 bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-[11px] rounded-lg transition-colors border border-teal-200/60"
                                                >
                                                    + Cobrar exacto BRL
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* PANEL VUELTO A ENTREGAR AL CLIENTE */}
                            {vueltoUSD > 0.005 && (
                                <div className="bg-emerald-50/90 border-2 border-emerald-300 rounded-2xl p-4 shadow-xs space-y-3 animate-fadeIn">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2">
                                        <div>
                                            <p className="text-sm font-black text-emerald-950 uppercase tracking-wide flex items-center gap-2">
                                                <Coins size={18} className="text-emerald-700" />
                                                Vuelto / Cambio a entregar al cliente:
                                            </p>
                                            <p className="text-[11px] text-emerald-800 font-medium">
                                                Equivalente a entregar según la moneda disponible en caja:
                                            </p>
                                        </div>
                                        <span className="text-sm font-black text-emerald-900 bg-emerald-200 px-3 py-1 rounded-xl font-mono">
                                            Vuelto: ${vueltoUSD.toFixed(2)} USD
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
                                        {isMonedaActiva('USD') && (
                                            <div className="bg-white rounded-xl p-3 border border-emerald-200 shadow-xs">
                                                <p className="text-[10px] text-slate-400 font-black uppercase">Vuelto en USD</p>
                                                <p className="font-mono font-black text-xl text-emerald-800 mt-1">${vueltoUSD.toFixed(2)}</p>
                                            </div>
                                        )}
                                        {isMonedaActiva('VES') && (
                                            <div className="bg-white rounded-xl p-3 border border-emerald-200 shadow-xs">
                                                <p className="text-[10px] text-slate-400 font-black uppercase">Vuelto en Bolívares</p>
                                                <p className="font-mono font-black text-xl text-emerald-800 mt-1">
                                                    Bs. {(vueltoUSD * tasas.VES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </p>
                                            </div>
                                        )}
                                        {isMonedaActiva('COP') && (
                                            <div className="bg-white rounded-xl p-3 border border-emerald-200 shadow-xs">
                                                <p className="text-[10px] text-slate-400 font-black uppercase">Vuelto en Pesos</p>
                                                <p className="font-mono font-black text-xl text-emerald-800 mt-1">
                                                    {Math.round(vueltoUSD * tasas.COP).toLocaleString('es-CO')} COP
                                                </p>
                                            </div>
                                        )}
                                        {isMonedaActiva('BRL') && (
                                            <div className="bg-white rounded-xl p-3 border border-emerald-200 shadow-xs">
                                                <p className="text-[10px] text-slate-400 font-black uppercase">Vuelto en Reales</p>
                                                <p className="font-mono font-black text-xl text-emerald-800 mt-1">
                                                    R$ {(vueltoUSD * tasas.BRL).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="bg-gray-50 p-8 flex flex-col md:flex-row justify-between items-center border-t border-gray-100 gap-6">
                    <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-center gap-4">
                        <div className="p-3 bg-blue-100 rounded-lg">
                            <Coins className="text-blue-600" />
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Total ({monedaDefecto})</p>
                            <p className="text-2xl font-black text-blue-700 font-mono">{formatPrecio(totalUSD)}</p>
                        </div>
                    </div>

                    <div className="text-right space-y-1 text-xs text-slate-500 font-mono">
                        {isMonedaActiva('USD') && monedaDefecto !== 'USD' && <p>≈ ${totalUSD.toFixed(2)} USD</p>}
                        {isMonedaActiva('COP') && monedaDefecto !== 'COP' && <p>≈ {equivalentes.cop.toLocaleString(undefined, { maximumFractionDigits: 0 })} COP</p>}
                        {isMonedaActiva('VES') && monedaDefecto !== 'VES' && <p>≈ {equivalentes.ves.toLocaleString(undefined, { maximumFractionDigits: 2 })} Bs</p>}
                        {isMonedaActiva('BRL') && monedaDefecto !== 'BRL' && <p>≈ R$ {equivalentes.brl.toLocaleString(undefined, { maximumFractionDigits: 2 })} BRL</p>}
                    </div>

                    <div className="text-right space-y-2 w-full md:w-auto">
                        <button
                            onClick={finalizarVenta}
                            disabled={items.length === 0}
                            className="mt-2 w-full md:w-auto bg-green-600 hover:bg-green-700 text-white px-10 py-4 rounded-2xl font-black text-lg shadow-xl shadow-green-200 flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-50 disabled:grayscale"
                        >
                            <Save size={24} /> FINALIZAR E IMPRIMIR
                        </button>
                    </div>
                </div>
            </div>

            {isModalOpen && (
                <ModalArticulo
                    abierto={isModalOpen}
                    soloBusqueda={true}
                    alCerrar={() => setIsModalOpen(false)}
                    onSelect={agregarItemAVenta}
                    tipo="venta"
                />
            )}

            <ModalCajaApertura
                abierto={showModalApertura}
                onAperturaExitosa={() => {
                    verificarSesion();
                }}
                onCancelar={() => {
                    setShowModalApertura(false);
                    if (esAdmin || userPermisos.includes('DASHBOARD')) {
                        navigate('/dashboard');
                    } else {
                        logout();
                    }
                }}
            />

            <ModalCajaCierre
                abierto={showModalCierre}
                sesionCajaId={sesionCajaId}
                onCierreExitoso={() => {
                    setShowModalCierre(false);
                    toast.success('Turno de caja cerrado exitosamente. Sesión finalizada.', 'Cierre de Caja');
                    logout();
                }}
                onClose={() => setShowModalCierre(false)}
            />

            <ModalAutorizarDescuentoUSD
                abierto={modalDescuentoOpen}
                subtotalUSD={subtotalUSD}
                descuentoActualUSD={descuentoUSD}
                descuentoActualPorcentaje={descuentoPorcentaje}
                onCerrar={() => setModalDescuentoOpen(false)}
                onDescuentoAplicado={({ porcentaje, descuentoUSD: montoUSD, adminAutorizador: admin, adminClave }) => {
                    setDescuentoPorcentaje(porcentaje);
                    setDescuentoUSD(montoUSD);
                    setAdminAutorizador(admin);
                    setAdminClaveAutorizacion(adminClave);
                }}
                onQuitarDescuento={quitarDescuento}
            />

            <div style={{ display: 'none' }}>
                <div ref={ticketRef} style={{ margin: 0, padding: 0 }}>
                    {ventaParaTicket && <TicketVenta venta={ventaParaTicket} />}
                </div>
            </div>

            <ModalHistorialTasas
                isOpen={modalHistorialOpen}
                onClose={() => setModalHistorialOpen(false)}
            />

            {modalClientesOpen && (
                <div className="fixed inset-0 z-[1050] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
                        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <User size={18} className="text-indigo-400" />
                                <div>
                                    <h3 className="text-sm font-black uppercase">Buscar Cliente Registrado</h3>
                                    <p className="text-[11px] text-slate-400">Filtra por nombre, cédula/RIF o teléfono y haz clic para seleccionarlo</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModalClientesOpen(false)}
                                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-4 border-b border-slate-100 bg-slate-50">
                            <div className="relative">
                                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    autoFocus
                                    value={busquedaCliente}
                                    onChange={(e) => setBusquedaCliente(e.target.value)}
                                    placeholder="Escribe nombre, cédula/RIF o teléfono del cliente..."
                                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>

                        <div className="p-4 overflow-y-auto flex-1 divide-y divide-slate-100">
                            {cargandoClientes ? (
                                <div className="py-10 text-center text-slate-400 text-xs font-semibold">
                                    Buscando clientes...
                                </div>
                            ) : clientesResultados.length === 0 ? (
                                <div className="py-10 text-center text-slate-400 text-xs font-medium">
                                    No se encontraron clientes registrados con &quot;{busquedaCliente}&quot;.
                                </div>
                            ) : (
                                clientesResultados.map((c) => (
                                    <div
                                        key={c.Id}
                                        onClick={() => seleccionarClienteRegistrado(c)}
                                        className="py-3 px-3 hover:bg-indigo-50/70 rounded-xl cursor-pointer flex items-center justify-between gap-3 transition-colors"
                                    >
                                        <div className="min-w-0">
                                            <p className="font-black text-slate-800 text-xs uppercase truncate">
                                                {c.Nombre}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                                                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                                    {c.Cedula}
                                                </span>
                                                {c.Telefono && <span>📞 {c.Telefono}</span>}
                                                {c.Direccion && <span className="truncate">📍 {c.Direccion}</span>}
                                            </div>
                                        </div>
                                        <span className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-[11px] font-bold shrink-0">
                                            Seleccionar
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {modalSuspendidasOpen && (
                <div className="fixed inset-0 z-[1050] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
                        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <Clock size={18} className="text-amber-400" />
                                <div>
                                    <h3 className="text-sm font-black uppercase">Ventas Suspendidas y Cotizaciones en Espera</h3>
                                    <p className="text-[11px] text-slate-400">Retoma cualquier factura guardada sin perder el avance</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModalSuspendidasOpen(false)}
                                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto flex-1 space-y-3">
                            {ventasSuspendidas.length === 0 ? (
                                <div className="py-10 text-center text-slate-400 text-xs font-medium">
                                    No hay ventas o cotizaciones en espera en este momento.
                                </div>
                            ) : (
                                ventasSuspendidas.map((vs) => (
                                    <div key={vs.Id} className="p-4 rounded-2xl border border-slate-200 hover:border-indigo-300 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono font-black text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                                                    {vs.Codigo}
                                                </span>
                                                <span className="font-bold text-slate-800 text-xs uppercase">
                                                    {vs.ClienteNombre || 'CLIENTE GENERAL'}
                                                </span>
                                                <span className="text-[11px] text-slate-500">
                                                    ({vs.totalItems} ítem(s) / {vs.totalUnidades} und)
                                                </span>
                                            </div>
                                            {vs.Nota && <p className="text-xs text-amber-800 font-semibold">📝 {vs.Nota}</p>}
                                            <p className="text-[10px] text-slate-400">
                                                Guardada por {vs.UsuarioNombre || 'Cajero'} • {new Date(vs.FechaActualizacion).toLocaleString()}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="font-mono font-black text-sm text-emerald-700 mr-2">
                                                {formatPrecio(Number(vs.TotalUSD || 0))}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => retomarVentaSuspendida(vs.Id)}
                                                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                            >
                                                <RotateCcw size={14} /> Retomar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => descartarVentaSuspendida(vs.Id)}
                                                className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl cursor-pointer"
                                                title="Descartar cotización"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
