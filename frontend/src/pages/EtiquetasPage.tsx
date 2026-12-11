import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { jsPDF } from 'jspdf';
import { descargarYGuardarArchivo } from '../utils/fileDownloader';
import {
  Tag,
  Search,
  ChevronRight,
  Printer,
  FileDown,
  RefreshCw,
  Box,
  Truck,
  CheckSquare,
  Square,
  AlertCircle,
  Coins,
  Copy,
  Plus,
  Minus,
  FileText,
  X,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useCurrency, type MonedaTipo } from '../context/CurrencyContext';
import { NumericInput } from '../components/NumericInput';

interface ArticleLabel {
  id: string | number;
  code: string;
  description: string;
  costUSD: number;
  salePriceUSD: number;
  priceCOP: number;
  priceVES: number;
  priceBRL: number;
  country: string;
  fechaEntrada?: string;
  fechaVencimiento: string;
  codigoDrogueria?: string;
  proveedorNombre?: string;
  facturaNumero?: string;
  articuloIdReal?: number;
  motivoReemplazo?: string;
  selected: boolean;
  cantidad: number;
}

interface PurchaseInvoice {
  Id: number;
  NumeroFactura: string;
  Fecha: string;
  Total: number;
  ProveedorNombre: string;
}

export type TamanoHoja = 'letter' | 'legal' | 'a4';

export const sheetConfig: Record<TamanoHoja, {
  nombre: string;
  descripcion: string;
  format: 'letter' | 'legal' | 'a4';
  widthMm: number;
  heightMm: number;
  marginLeftMm: number;
  marginTopMm: number;
  labelsPerRow: number;
  labelsPerColumn: number;
  labelsPerPage: number;
  pageCssSize: string;
  cssPadding: string;
  cssWidth: string;
}> = {
  letter: {
    nombre: 'Carta (Letter)',
    descripcion: '215.9 x 279.4 mm (6 col x 10 filas = 60 etiquetas por hoja)',
    format: 'letter',
    widthMm: 215.9,
    heightMm: 279.4,
    marginLeftMm: 12.95,
    marginTopMm: 5.7,
    labelsPerRow: 6,
    labelsPerColumn: 10,
    labelsPerPage: 60,
    pageCssSize: 'letter portrait',
    cssPadding: '5.7mm 12.95mm',
    cssWidth: '215.9mm',
  },
  legal: {
    nombre: 'Oficio (Legal)',
    descripcion: '215.9 x 355.6 mm (6 col x 12 filas = 72 etiquetas por hoja)',
    format: 'legal',
    widthMm: 215.9,
    heightMm: 355.6,
    marginLeftMm: 12.95,
    marginTopMm: 16.8,
    labelsPerRow: 6,
    labelsPerColumn: 12,
    labelsPerPage: 72,
    pageCssSize: 'legal portrait',
    cssPadding: '16.8mm 12.95mm',
    cssWidth: '215.9mm',
  },
  a4: {
    nombre: 'A4',
    descripcion: '210 x 297 mm (6 col x 10 filas = 60 etiquetas por hoja)',
    format: 'a4',
    widthMm: 210,
    heightMm: 297,
    marginLeftMm: 10,
    marginTopMm: 14.5,
    labelsPerRow: 6,
    labelsPerColumn: 10,
    labelsPerPage: 60,
    pageCssSize: 'A4 portrait',
    cssPadding: '14.5mm 10mm',
    cssWidth: '210mm',
  },
};

export const EtiquetasPage = () => {
  const {
    monedaDefecto,
    monedasActivas,
    isMonedaActiva,
    tasaCOP,
    tasaVES,
    tasaBRL,
  } = useCurrency();

  const [sourceTab, setSourceTab] = useState<'inventario' | 'compras' | 'pendientes'>('inventario');
  const [pendientesCount, setPendientesCount] = useState<number>(0);
  const [monedaEtiqueta, setMonedaEtiqueta] = useState<MonedaTipo>(monedaDefecto || 'USD');
  const [monedaSecundaria, setMonedaSecundaria] = useState<string>('NONE');

  const [rateCOP, setRateCOP] = useState<number>(tasaCOP || 4000);
  const [rateVES, setRateVES] = useState<number>(tasaVES || 820);
  const [rateBRL, setRateBRL] = useState<number>(tasaBRL || 5.5);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Cantidad para aplicar en lote
  const [cantidadLote, setCantidadLote] = useState<number>(1);

  // Configuración de tamaño de hoja para exportación / impresión
  const [tamanoHoja, setTamanoHoja] = useState<TamanoHoja>('letter');

  // Inventario & Compras state
  const [articles, setArticles] = useState<ArticleLabel[]>([]);
  const [purchases, setPurchases] = useState<PurchaseInvoice[]>([]);
  const [selectedPurchaseIds, setSelectedPurchaseIds] = useState<number[]>([]);
  const [purchaseSearch, setPurchaseSearch] = useState<string>('');
  const [isPurchasesOpen, setIsPurchasesOpen] = useState<boolean>(true);

  // Sincronizar moneda por defecto y tasas cuando cambie la configuración
  useEffect(() => {
    if (monedaDefecto && isMonedaActiva(monedaDefecto)) {
      setMonedaEtiqueta(monedaDefecto);
    } else if (monedasActivas.length > 0) {
      setMonedaEtiqueta(monedasActivas[0]);
    }
    if (tasaCOP) setRateCOP(tasaCOP);
    if (tasaVES) setRateVES(tasaVES);
    if (tasaBRL) setRateBRL(tasaBRL);
  }, [monedaDefecto, monedasActivas, tasaCOP, tasaVES, tasaBRL]);

  // Ajustar moneda secundaria si la actual ya no está activa o coincide con la principal
  useEffect(() => {
    const otrasActivas = monedasActivas.filter((m) => m !== monedaEtiqueta);
    if (otrasActivas.length === 0) {
      setMonedaSecundaria('NONE');
    } else if (monedaSecundaria !== 'NONE' && (!isMonedaActiva(monedaSecundaria) || monedaSecundaria === monedaEtiqueta)) {
      setMonedaSecundaria(otrasActivas[0]);
    } else if (monedaSecundaria === 'NONE' && otrasActivas.length > 0) {
      setMonedaSecundaria(otrasActivas[0]);
    }
  }, [monedaEtiqueta, monedasActivas]);

  const showMsg = (text: string, type: 'success' | 'error') => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 4000);
  };

  const getCodigoDrogueria = (proveedor?: string): string => {
    if (!proveedor) return '';
    const u = proveedor.toUpperCase();
    if (u.includes('MAFAR')) return 'M';
    if (u.includes('NENA')) return 'DN';
    if (u.includes('DROSY') || u.includes('SYMCA')) return 'DS';
    if (u.includes('CRIST')) return 'CM';
    return '';
  };

  // Formatear precio COP compacto para esquina inferior derecha (en miles sin decimales ni etiqueta, ej. 108.000 -> 108)
  const formatPrecioCOPCompacto = (priceCOP: number, salePriceUSD?: number, rateCOPVal?: number): string => {
    let cop = priceCOP;
    if ((!cop || cop <= 0) && salePriceUSD && rateCOPVal) {
      cop = salePriceUSD * rateCOPVal;
    }
    if (!cop || isNaN(cop) || cop <= 0) return '';
    const val = cop >= 1000 ? Math.round(cop / 1000) : Math.round(cop);
    return String(val);
  };

  // Formatear fecha de entrada de la mercancía -> Fecha completa (DD/MM/AAAA)
  const formatFechaEntradaDisplay = (dateString?: string): string => {
    if (!dateString || String(dateString).trim() === '' || String(dateString).includes('1900') || String(dateString).includes('1970')) {
      return 'E: S/FE';
    }
    const str = String(dateString).trim();
    // Si ya viene formateado como DD/MM/YYYY
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
      const [d, m, y] = str.split('/');
      return `E: ${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
    }
    // Si viene como MM/YY o MM/YYYY heredado
    if (/^\d{1,2}\/\d{2,4}$/.test(str)) {
      const p = str.split('/');
      const m = p[0].padStart(2, '0');
      const y = p[1].length === 2 ? `20${p[1]}` : p[1];
      return `E: ${m}/${y}`;
    }
    // Si viene como fecha completa (DD-MM-YYYY, YYYY-MM-DD o ISO datetime)
    try {
      const parts = str.split(/[\/\-\.\sT]/);
      if (parts.length >= 3) {
        let day = '';
        let month = '';
        let year = '';
        if (parts[0].length === 4) {
          // YYYY-MM-DD
          year = parts[0];
          month = parts[1].padStart(2, '0');
          day = parts[2].padStart(2, '0');
        } else {
          // DD/MM/YYYY o DD-MM-YYYY
          day = parts[0].padStart(2, '0');
          month = parts[1].padStart(2, '0');
          year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
        }
        if (day && month && year && !isNaN(Number(day)) && !isNaN(Number(month)) && !isNaN(Number(year))) {
          return `E: ${day}/${month}/${year}`;
        }
      }
    } catch {
      // fallback
    }
    return 'E: S/FE';
  };

  // Formatear fecha de vencimiento (Si no es válida, muestra S/FV)
  const formatVencimientoDisplay = (dateString: string): string => {
    if (!dateString || String(dateString).trim() === '' || String(dateString).includes('1900')) {
      return 'S/FV';
    }
    try {
      const str = String(dateString).trim();
      const parts = str.split(/[\/\-\.\sT]/);
      if (parts.length >= 3) {
        let month = '';
        let year = '';
        if (parts[0].length === 4) {
          year = parts[0].substring(2);
          month = parts[1].padStart(2, '0');
        } else {
          month = parts[1].padStart(2, '0');
          year = parts[2].length === 4 ? parts[2].substring(2) : parts[2];
        }
        if (month && year && month !== '00' && !isNaN(Number(month)) && !isNaN(Number(year))) {
          return `${month}/${year}`;
        }
      }
    } catch {
      // fallback
    }
    return 'S/FV';
  };

  // Cargar inventario completo
  const loadInventario = async () => {
    setLoading(true);
    try {
      const res = await api.get('/etiquetas/inventario');
      const rawData = res.data || [];
      const mapped: ArticleLabel[] = rawData.map((item: any) => {
        const saleUSD = Number(item.PrecioVentaUSD || item.PrecioVenta || 0);
        const pCOP = item.PrecioVentaCOP ? Number(item.PrecioVentaCOP) : saleUSD * rateCOP;
        const pVES = item.PrecioVentaVES ? Number(item.PrecioVentaVES) : saleUSD * rateVES;
        const pBRL = saleUSD * rateBRL;

        return {
          id: `inv-${item.Id}`,
          code: item.CodigoBarra || item.Codigo || '',
          description: item.Descripcion || item.Nombre || '',
          costUSD: Number(item.CostoCompraUSD || item.CostoCompra || 0),
          salePriceUSD: saleUSD,
          priceCOP: pCOP,
          priceVES: pVES,
          priceBRL: pBRL,
          country: 'COL',
          fechaEntrada: item.FechaEntrada || '',
          fechaVencimiento: item.FechaVencimiento || '',
          codigoDrogueria: '',
          proveedorNombre: item.ProveedorNombre || '',
          selected: true,
          cantidad: 1, // Por defecto 1 etiqueta por artículo
        };
      });
      setArticles(mapped);
      showMsg(`Se cargaron ${mapped.length} artículos del inventario.`, 'success');
    } catch (err: any) {
      console.error('Error al cargar inventario para etiquetas:', err);
      showMsg('Error al cargar artículos del inventario.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Cargar lista de compras
  const loadPurchasesList = async () => {
    try {
      const res = await api.get('/etiquetas/compras');
      setPurchases(res.data || []);
    } catch (err) {
      console.error('Error al cargar lista de compras:', err);
    }
  };

  const filteredPurchases = useMemo(() => {
    if (!purchaseSearch.trim()) return purchases;
    const q = purchaseSearch.toLowerCase();
    return purchases.filter(
      (p) =>
        (p.NumeroFactura && p.NumeroFactura.toLowerCase().includes(q)) ||
        (p.ProveedorNombre && p.ProveedorNombre.toLowerCase().includes(q)) ||
        (p.Fecha && p.Fecha.toLowerCase().includes(q))
    );
  }, [purchases, purchaseSearch]);

  const toggleSelectPurchase = (id: number) => {
    setSelectedPurchaseIds((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const selectAllPurchases = () => {
    const ids = filteredPurchases.map((p) => p.Id);
    setSelectedPurchaseIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const deselectAllPurchases = () => {
    setSelectedPurchaseIds([]);
  };

  // Cargar compras seleccionadas (múltiples)
  const loadSelectedPurchases = async (purchaseIds?: number[]) => {
    const idsToLoad = purchaseIds || selectedPurchaseIds;
    if (!idsToLoad || idsToLoad.length === 0) {
      showMsg('Selecciona al menos una factura de compra.', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/etiquetas/compras/${idsToLoad.join(',')}`);
      const rawData = res.data || [];
      const mapped: ArticleLabel[] = rawData.map((item: any) => {
        const saleUSD = Number(item.PrecioVentaUSD || item.PrecioVenta || 0);
        const pCOP = item.PrecioVentaCOP ? Number(item.PrecioVentaCOP) : saleUSD * rateCOP;
        const pVES = item.PrecioVentaVES ? Number(item.PrecioVentaVES) : saleUSD * rateVES;
        const pBRL = saleUSD * rateBRL;
        const cantCompra = Math.max(1, parseInt(item.Cantidad) || 1);

        return {
          id: `comp-${item.DetalleId || item.Id}-${item.Id}-${item.CompraId || ''}`,
          code: item.CodigoBarra || item.Codigo || '',
          description: item.Descripcion || item.Nombre || '',
          costUSD: Number(item.CostoCompraUSD || item.CostoCompra || 0),
          salePriceUSD: saleUSD,
          priceCOP: pCOP,
          priceVES: pVES,
          priceBRL: pBRL,
          country: 'COL',
          fechaEntrada: item.FechaEntrada || item.Fecha || '',
          fechaVencimiento: item.FechaVencimiento || '',
          codigoDrogueria: '',
          proveedorNombre: item.ProveedorNombre || '',
          facturaNumero: item.NumeroFactura || '',
          selected: true,
          cantidad: cantCompra, // Por defecto la cantidad de la compra
        };
      });
      setArticles(mapped);
      showMsg(`Se cargaron ${mapped.length} artículos de ${idsToLoad.length} factura(s) seleccionada(s).`, 'success');
    } catch (err) {
      console.error('Error al cargar detalle de compras:', err);
      showMsg('Error al cargar los artículos de las facturas seleccionadas.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Cargar cola de etiquetas pendientes de reemplazo (desde Modo Admin en Inventario)
  const loadPendientes = async (soloConteo = false) => {
    if (!soloConteo) setLoading(true);
    try {
      const res = await api.get('/etiquetas/pendientes');
      const rawData = Array.isArray(res.data) ? res.data : [];
      setPendientesCount(rawData.length);
      if (soloConteo) return;

      const mapped: ArticleLabel[] = rawData.map((item: any) => {
        const saleUSD = Number(item.PrecioVentaUSD || item.PrecioVenta || 0);
        const pCOP = item.PrecioVentaCOP ? Number(item.PrecioVentaCOP) : saleUSD * rateCOP;
        const pVES = item.PrecioVentaVES ? Number(item.PrecioVentaVES) : saleUSD * rateVES;
        const pBRL = saleUSD * rateBRL;
        return {
          id: `pend-${item.PendienteId || item.Id}`,
          articuloIdReal: Number(item.Id),
          code: item.CodigoBarra || item.Codigo || '',
          description: item.Descripcion || item.Nombre || '',
          costUSD: Number(item.CostoCompraUSD || item.CostoCompra || 0),
          salePriceUSD: saleUSD,
          priceCOP: pCOP,
          priceVES: pVES,
          priceBRL: pBRL,
          country: 'COL',
          fechaEntrada: item.FechaEntrada || '',
          fechaVencimiento: item.FechaVencimiento || '',
          codigoDrogueria: '',
          proveedorNombre: item.ProveedorNombre || '',
          motivoReemplazo: item.Motivo || 'Corrección en Inventario',
          selected: true,
          cantidad: Math.max(1, parseInt(item.Cantidad) || 1),
        };
      });
      setArticles(mapped);
      showMsg(
        mapped.length > 0
          ? `Se cargaron ${mapped.length} etiqueta(s) pendientes por reemplazo.`
          : 'No hay etiquetas pendientes por reemplazo en este momento.',
        'success'
      );
    } catch (err) {
      console.error('Error cargando etiquetas pendientes:', err);
      if (!soloConteo) showMsg('Error al cargar etiquetas pendientes de reemplazo.', 'error');
    } finally {
      if (!soloConteo) setLoading(false);
    }
  };

  const marcarPendientesImpresas = async (soloSeleccionadas: boolean) => {
    try {
      const ids = soloSeleccionadas
        ? articles.filter((a) => a.selected && a.articuloIdReal).map((a) => a.articuloIdReal)
        : [];
      if (soloSeleccionadas && ids.length === 0) {
        showMsg('Selecciona al menos un artículo para marcar como impreso.', 'error');
        return;
      }
      await api.post('/etiquetas/pendientes/marcar-impresas', { ids });
      showMsg('Etiquetas marcadas como impresas y retiradas de la cola.', 'success');
      await loadPendientes(false);
    } catch (err) {
      showMsg('No se pudo actualizar la cola de etiquetas.', 'error');
    }
  };

  useEffect(() => {
    loadInventario();
    loadPurchasesList();
    loadPendientes(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recalcular precios cuando cambian las tasas
  useEffect(() => {
    setArticles((prev) =>
      prev.map((art) => ({
        ...art,
        priceCOP: art.salePriceUSD * rateCOP,
        priceVES: art.salePriceUSD * rateVES,
        priceBRL: art.salePriceUSD * rateBRL,
      }))
    );
  }, [rateCOP, rateVES, rateBRL]);

  // Selección/deselección de artículos
  const toggleSelectAll = () => {
    const allSelected = articles.every((a) => a.selected);
    setArticles((prev) => prev.map((a) => ({ ...a, selected: !allSelected })));
  };

  const toggleSelectOne = (id: string | number) => {
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, selected: !a.selected } : a))
    );
  };

  // Modificar cantidad individual de etiquetas
  const updateCantidad = (id: string | number, newCant: number) => {
    const cantValida = Math.max(1, Math.min(999, Math.floor(newCant) || 1));
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, cantidad: cantValida } : a))
    );
  };

  // Aplicar cantidad a todos los artículos seleccionados
  const aplicarCantidadEnLote = () => {
    const cantValida = Math.max(1, Math.min(999, Math.floor(cantidadLote) || 1));
    setArticles((prev) =>
      prev.map((a) => (a.selected ? { ...a, cantidad: cantValida } : a))
    );
    showMsg(`Se asignó ${cantValida} etiqueta(s) a los artículos seleccionados.`, 'success');
  };

  // Filtrado de artículos para la tabla
  const filteredArticles = articles.filter(
    (art) =>
      art.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Lista expandida según la cantidad personalizada de cada artículo seleccionado
  const labelsToRender = useMemo(() => {
    const result: ArticleLabel[] = [];
    for (const art of articles) {
      if (art.selected && art.cantidad > 0) {
        for (let i = 0; i < art.cantidad; i++) {
          result.push(art);
        }
      }
    }
    return result;
  }, [articles]);

  // Agrupar etiquetas por hoja según el tamaño de papel configurado
  const paginasParaImpresion = useMemo(() => {
    const perPage = sheetConfig[tamanoHoja].labelsPerPage;
    const pages: ArticleLabel[][] = [];
    for (let i = 0; i < labelsToRender.length; i += perPage) {
      pages.push(labelsToRender.slice(i, i + perPage));
    }
    return pages.length > 0 ? pages : [[]];
  }, [labelsToRender, tamanoHoja]);

  const totalArticulosSeleccionados = useMemo(
    () => articles.filter((a) => a.selected).length,
    [articles]
  );

  // Formateador estricto para etiquetas (solo monedas activas)
  const formatPrecioParaEtiqueta = (art: ArticleLabel, moneda: string): string => {
    if (moneda === 'COP' && isMonedaActiva('COP')) {
      return `$${Math.round(art.priceCOP).toLocaleString('es-CO')} COP`;
    }
    if (moneda === 'VES' && isMonedaActiva('VES')) {
      return `Bs. ${art.priceVES.toFixed(2)}`;
    }
    if (moneda === 'BRL' && isMonedaActiva('BRL')) {
      return `R$ ${art.priceBRL.toFixed(2)}`;
    }
    if (moneda === 'USD' && isMonedaActiva('USD')) {
      return `USD $${art.salePriceUSD.toFixed(2)}`;
    }
    return '';
  };

  const getPrimaryPriceText = (art: ArticleLabel): string => {
    return formatPrecioParaEtiqueta(art, monedaEtiqueta) || `USD $${art.salePriceUSD.toFixed(2)}`;
  };

  const getSecondaryPriceText = (art: ArticleLabel): string | null => {
    if (!monedaSecundaria || monedaSecundaria === 'NONE' || !isMonedaActiva(monedaSecundaria)) {
      return null;
    }
    return formatPrecioParaEtiqueta(art, monedaSecundaria);
  };

  // HTML individual para etiquetas según muestra real
  const renderLabelContent = (art: ArticleLabel, isPrint: boolean) => {
    const descClass = isPrint ? 'a4-label-description' : 'label-description';
    const refTitleClass = isPrint ? 'a4-label-ref-title' : 'label-ref-title';
    const refAmountClass = isPrint ? 'a4-label-ref-amount' : 'label-ref-amount';
    const entradaClass = isPrint ? 'a4-label-entrada' : 'label-entrada';
    const bottomRowClass = isPrint ? 'a4-label-bottom-row' : 'label-bottom-row';
    const drogClass = isPrint ? 'a4-label-drog' : 'label-drog';
    const vencClass = isPrint ? 'a4-label-venc' : 'label-venc';
    const copClass = isPrint ? 'a4-label-cop' : 'label-cop';
    const codeClass = isPrint ? 'a4-label-code' : 'label-code';

    const formattedVenc = formatVencimientoDisplay(art.fechaVencimiento);
    const entradaText = formatFechaEntradaDisplay(art.fechaEntrada);
    const copText = formatPrecioCOPCompacto(art.priceCOP, art.salePriceUSD, rateCOP);

    return (
      <>
        <div className={descClass}>{art.description}</div>
        <div className={isPrint ? 'a4-label-ref-block' : 'label-ref-block'}>
          <div className={refTitleClass}>REF</div>
          <div className={refAmountClass}>{art.salePriceUSD.toFixed(2).replace('.', ',')}</div>
        </div>
        <div className={entradaClass}>{entradaText}</div>
        <div className={bottomRowClass}>
          <span className={drogClass}></span>
          <span className={vencClass}>COL {formattedVenc}</span>
          <span className={copClass}>{copText}</span>
        </div>
        <div className={codeClass}>{art.code}</div>
      </>
    );
  };

  // Generación del archivo PDF mediante jsPDF según tamaño de hoja configurado (Carta, Oficio, A4)
  const generatePDF = async () => {
    if (labelsToRender.length === 0) {
      showMsg('No hay etiquetas seleccionadas para generar el PDF.', 'error');
      return;
    }

    const currentConfig = sheetConfig[tamanoHoja];

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: currentConfig.format
    });

    const marginLeft = currentConfig.marginLeftMm;
    const marginTop = currentConfig.marginTopMm;
    const labelWidth = 30; // 3 cm
    const labelHeight = 25; // 2.5 cm
    const gapX = 2;
    const gapY = 2;

    const labelsPerRow = currentConfig.labelsPerRow;
    const labelsPerColumn = currentConfig.labelsPerColumn;

    let currentPage = 0;
    let labelIndex = 0;

    const addPage = () => {
      if (currentPage > 0) {
        doc.addPage();
      }
      currentPage++;
      labelIndex = 0;
    };

    addPage();

    labelsToRender.forEach((art) => {
      if (labelIndex >= labelsPerRow * labelsPerColumn) {
        addPage();
      }

      const row = Math.floor(labelIndex / labelsPerRow);
      const col = labelIndex % labelsPerRow;

      const x = marginLeft + col * (labelWidth + gapX);
      const y = marginTop + row * (labelHeight + gapY);

      // Dibujar marco externo de la etiqueta 30x25 mm (3cm x 2.5cm)
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.2);
      doc.rect(x, y, labelWidth, labelHeight);

      // 1. Descripción (Máximo 2 líneas, fuente ajustada a 5.6pt)
      doc.setFontSize(5.6);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);

      const rawDesc = art.description || '';
      const splitDesc = doc.splitTextToSize(rawDesc, labelWidth - 3);
      let descLines: string[] = splitDesc.slice(0, 2);
      if (splitDesc.length > 2) {
        if (descLines[1].length > 15) {
          descLines[1] = descLines[1].substring(0, 13) + '...';
        } else {
          descLines[1] = descLines[1] + '...';
        }
      }

      if (descLines.length === 1) {
        doc.text(descLines[0], x + labelWidth / 2, y + 3.2, { align: 'center' });
      } else {
        doc.text(descLines[0], x + labelWidth / 2, y + 2.6, { align: 'center' });
        doc.text(descLines[1], x + labelWidth / 2, y + 4.9, { align: 'center' });
      }

      // 2. Bloque REF (REF centrado arriba, precio en divisas abajo)
      doc.setFontSize(5.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('REF', x + labelWidth / 2, y + 8.2, { align: 'center' });

      doc.setFontSize(9.8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      const amountStr = art.salePriceUSD.toFixed(2).replace('.', ',');
      doc.text(amountStr, x + labelWidth / 2, y + 11.8, { align: 'center' });

      // 3. Fecha de Entrada (ARRIBA de fecha de vencimiento)
      doc.setFontSize(4.8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(60, 60, 60);
      const entradaText = formatFechaEntradaDisplay(art.fechaEntrada);
      doc.text(entradaText, x + labelWidth / 2, y + 15.2, { align: 'center' });

      // 4. Fila inferior: Centro COL MM/AA, COP derecha
      const formattedVenc = formatVencimientoDisplay(art.fechaVencimiento);
      const copText = formatPrecioCOPCompacto(art.priceCOP, art.salePriceUSD, rateCOP);

      // Centro: COL + Vencimiento
      doc.setFontSize(5.8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text(`COL ${formattedVenc}`, x + labelWidth / 2, y + 19.2, { align: 'center' });

      // Derecha: Precio COP sin decimales ni etiqueta
      if (copText) {
        doc.setFontSize(7.2);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);
        doc.text(copText, x + labelWidth - 1.2, y + 19.2, { align: 'right' });
      }

      // 5. Código de barras del artículo al final
      doc.setFontSize(5.5);
      doc.setFont('courier', 'bold');
      doc.setTextColor(0, 0, 0);
      let codeText = String(art.code || '').trim();
      if (codeText.length > 18) {
        codeText = codeText.substring(0, 18);
      }
      doc.text(codeText, x + labelWidth / 2, y + 23.4, { align: 'center' });

      labelIndex++;
    });

    const base64 = doc.output('datauristring').split(',')[1];
    const fileName = `etiquetas_${tamanoHoja}_${labelsToRender.length}.pdf`;
    await descargarYGuardarArchivo(fileName, base64, true);
    showMsg(`PDF generado (${currentConfig.nombre}) con ${labelsToRender.length} etiqueta(s).`, 'success');
  };

  const handlePrint = () => {
    if (labelsToRender.length === 0) {
      showMsg('No hay etiquetas seleccionadas para imprimir.', 'error');
      return;
    }
    window.print();
  };

  // Monedas secundarias disponibles (solo aquellas activas distintas a la principal)
  const opcionesSecundarias = useMemo(() => {
    return monedasActivas.filter((m) => m !== monedaEtiqueta);
  }, [monedasActivas, monedaEtiqueta]);

  return (
    <div className="space-y-6">
      {/* Estilos embebidos para pantalla e impresión A4 */}
      <style>{`
        .labels-container {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
          gap: 12px;
          margin-top: 15px;
        }
        
        .label {
          width: 132px;
          height: 110px;
          border: 1px solid #ddd;
          padding: 6px;
          font-size: 9px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          background-color: white;
          box-shadow: 0 2px 4px rgba(0,0,0,0.08);
          break-inside: avoid;
          text-align: center;
          border-radius: 4px;
          overflow: hidden;
        }
        
        .label-description {
          font-weight: bold;
          font-size: 8.5px;
          margin-bottom: 1px;
          overflow: hidden;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          height: 20px;
          line-height: 10px;
          color: #1e293b;
        }
        
        .label-ref-block {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          margin: 1px 0;
        }
        
        .label-ref-title {
          font-size: 8.5px;
          font-weight: 800;
          color: #475569;
          letter-spacing: 0.5px;
          line-height: 9px;
        }
        
        .label-ref-amount {
          font-weight: 900;
          font-size: 14px;
          color: #0f172a;
          line-height: 15px;
        }
        
        .label-entrada {
          font-size: 7.5px;
          color: #64748b;
          line-height: 9px;
          font-weight: 600;
        }
        
        .label-bottom-row {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          width: 100%;
        }
        
        .label-drog {
          font-size: 9px;
          font-weight: 900;
          color: #0f172a;
          min-width: 20px;
          text-align: left;
        }
        
        .label-venc {
          font-size: 8.5px;
          font-weight: 700;
          color: #0f172a;
          text-align: center;
          flex: 1;
        }
        
        .label-cop {
          font-size: 10.5px;
          font-weight: 900;
          color: #0f172a;
          min-width: 24px;
          text-align: right;
        }

        .label-code {
          font-family: 'Courier New', Courier, monospace;
          font-size: 8px;
          font-weight: 700;
          color: #334155;
          letter-spacing: 0.5px;
          line-height: 9px;
          text-align: center;
          margin-top: 1px;
        }

        .print-sheet {
          display: grid;
          grid-template-columns: repeat(6, 30mm);
          grid-auto-rows: 25mm;
          column-gap: 2mm;
          row-gap: 2mm;
          background-color: white;
          box-sizing: border-box;
          page-break-after: always;
          break-after: page;
        }

        .sheet-letter {
          width: 215.9mm;
          padding: 5.7mm 12.95mm;
        }

        .sheet-legal {
          width: 215.9mm;
          padding: 16.8mm 12.95mm;
        }

        .sheet-a4 {
          width: 210mm;
          padding: 14.5mm 10mm;
        }

        .a4-label {
          width: 30mm;
          height: 25mm;
          border: 1px solid #b4b4b4;
          box-sizing: border-box;
          padding: 1.2mm 1.2mm 1.0mm 1.2mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          text-align: center;
          background: #fff;
          page-break-inside: avoid;
          break-inside: avoid;
          overflow: hidden;
        }

        .a4-label-description {
          font-family: Arial, sans-serif;
          font-size: 5.5pt;
          font-weight: bold;
          line-height: 6.5pt;
          max-height: 13pt;
          overflow: hidden;
          color: #000;
          text-align: center;
        }

        .a4-label-ref-block {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          margin: 0.1mm 0;
        }

        .a4-label-ref-title {
          font-family: Arial, sans-serif;
          font-size: 5.8pt;
          font-weight: bold;
          color: #000;
          line-height: 6.5pt;
          letter-spacing: 0.5px;
        }

        .a4-label-ref-amount {
          font-family: Arial, sans-serif;
          font-size: 9.8pt;
          font-weight: 900;
          color: #000;
          line-height: 10.5pt;
        }

        .a4-label-entrada {
          font-family: Arial, sans-serif;
          font-size: 4.8pt;
          font-weight: normal;
          color: #333;
          line-height: 5.5pt;
          text-align: center;
        }

        .a4-label-bottom-row {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          width: 100%;
          padding-top: 0.1mm;
        }

        .a4-label-drog {
          font-family: Arial, sans-serif;
          font-size: 6.5pt;
          font-weight: 900;
          color: #000;
          min-width: 4.5mm;
          text-align: left;
        }

        .a4-label-venc {
          font-family: Arial, sans-serif;
          font-size: 5.8pt;
          font-weight: bold;
          color: #000;
          text-align: center;
          flex: 1;
        }

        .a4-label-cop {
          font-family: Arial, sans-serif;
          font-size: 7.2pt;
          font-weight: 900;
          color: #000;
          min-width: 5.5mm;
          text-align: right;
        }

        .a4-label-code {
          font-family: 'Courier New', Courier, monospace;
          font-size: 5.5pt;
          font-weight: bold;
          color: #000;
          line-height: 6pt;
          letter-spacing: 0.3px;
          text-align: center;
        }
        
        @media print {
          @page {
            size: ${sheetConfig[tamanoHoja].pageCssSize};
            margin: 0;
          }
          
          body * {
            visibility: hidden;
          }
          
          .print-section, .print-section * {
            visibility: visible;
          }
          
          .print-section {
            position: absolute;
            left: 0;
            top: 0;
            width: ${sheetConfig[tamanoHoja].cssWidth};
            margin: 0;
            padding: 0;
          }
          
          .print-sheet {
            box-shadow: none;
            margin: 0 auto;
          }
          
          .a4-label {
            border: 1px solid #000;
          }
        }
      `}</style>

      {/* HEADER BREADCRUMB */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Link to="/dashboard" className="hover:text-indigo-600">
              Inicio
            </Link>
            <ChevronRight size={12} />
            <span className="text-slate-700">Etiquetas de Precios</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <Tag size={24} className="text-indigo-600" />
            Generador de Etiquetas de Precios
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Solo muestra monedas activas en configuración y permite definir la cantidad de etiquetas por artículo
          </p>
        </div>

        {/* CONTROLES DE MONEDAS ACTIVAS Y TASAS */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Moneda Principal */}
          <div className="bg-indigo-50/80 border border-indigo-200/80 p-2 px-3 rounded-xl flex items-center gap-2">
            <Coins size={16} className="text-indigo-600" />
            <span className="text-xs font-bold text-indigo-900">Moneda Principal:</span>
            <select
              className="px-2 py-1 bg-white border border-indigo-300 rounded-lg text-xs font-bold text-indigo-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
              value={monedaEtiqueta}
              onChange={(e) => setMonedaEtiqueta(e.target.value as MonedaTipo)}
            >
              {monedasActivas.map((m) => (
                <option key={m} value={m}>
                  {m === 'USD' && 'Dólares (USD $)'}
                  {m === 'COP' && 'Pesos (COP $)'}
                  {m === 'VES' && 'Bolívares (VES Bs.)'}
                  {m === 'BRL' && 'Reales (BRL R$)'}
                </option>
              ))}
            </select>
          </div>

          {/* Moneda Secundaria (solo activas) */}
          {opcionesSecundarias.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 p-2 px-3 rounded-xl flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600">Moneda Secundaria:</span>
              <select
                className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
                value={monedaSecundaria}
                onChange={(e) => setMonedaSecundaria(e.target.value)}
              >
                <option value="NONE">-- Ninguna (1 sola moneda) --</option>
                {opcionesSecundarias.map((m) => (
                  <option key={m} value={m}>
                    {m === 'USD' && 'Dólares (USD $)'}
                    {m === 'COP' && 'Pesos (COP $)'}
                    {m === 'VES' && 'Bolívares (VES Bs.)'}
                    {m === 'BRL' && 'Reales (BRL R$)'}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Tasas sólo si están activas */}
          {isMonedaActiva('COP') && (
            <div className="bg-slate-50 border border-slate-200 p-2 px-3 rounded-xl flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase">Tasa COP:</span>
              <NumericInput
                className="w-20 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-indigo-700 outline-none focus:ring-2 focus:ring-indigo-500/20 font-mono"
                value={rateCOP}
                onChange={(e) => setRateCOP(parseFloat(e.target.value) || 0)}
                step="1"
                min="0"
              />
            </div>
          )}

          {isMonedaActiva('VES') && (
            <div className="bg-slate-50 border border-slate-200 p-2 px-3 rounded-xl flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase">Tasa VES:</span>
              <NumericInput
                className="w-20 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-emerald-700 outline-none focus:ring-2 focus:ring-emerald-500/20 font-mono"
                value={rateVES}
                onChange={(e) => setRateVES(parseFloat(e.target.value) || 0)}
                step="0.1"
                min="0"
              />
            </div>
          )}

          {isMonedaActiva('BRL') && (
            <div className="bg-slate-50 border border-slate-200 p-2 px-3 rounded-xl flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase">Tasa BRL:</span>
              <NumericInput
                className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-amber-700 outline-none focus:ring-2 focus:ring-amber-500/20 font-mono"
                value={rateBRL}
                onChange={(e) => setRateBRL(parseFloat(e.target.value) || 0)}
                step="0.05"
                min="0"
              />
            </div>
          )}

          {/* Selector de Tamaño de Hoja */}
          <div className="bg-slate-50 border border-slate-200 p-2 px-3 rounded-xl flex items-center gap-2">
            <FileText size={16} className="text-indigo-600" />
            <span className="text-xs font-bold text-slate-600">Hoja:</span>
            <select
              className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
              value={tamanoHoja}
              onChange={(e) => setTamanoHoja(e.target.value as TamanoHoja)}
            >
              <option value="letter">Carta (60 / hoja)</option>
              <option value="legal">Oficio (72 / hoja)</option>
              <option value="a4">A4 (60 / hoja)</option>
            </select>
          </div>
        </div>
      </div>

      {/* ALERT MESSAGE */}
      {message && (
        <div
          className={`p-4 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <AlertCircle size={16} />
          <span>{message.text}</span>
        </div>
      )}

      {/* SELECTOR DE FUENTE DE DATOS */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4">
        <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider">
          Seleccionar Fuente de Artículos
        </h2>

        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 pb-4">
          <button
            type="button"
            onClick={() => {
              setSourceTab('inventario');
              loadInventario();
            }}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
              sourceTab === 'inventario'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Box size={16} />
            Todo el Inventario
          </button>

          <button
            type="button"
            onClick={() => {
              setSourceTab('compras');
              loadPurchasesList();
            }}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
              sourceTab === 'compras'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Truck size={16} />
            Por Factura de Compra
          </button>

          <button
            type="button"
            onClick={() => {
              setSourceTab('pendientes');
              loadPendientes(false);
            }}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
              sourceTab === 'pendientes'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                : pendientesCount > 0
                ? 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Tag size={16} />
            Por Reemplazo / Inventario
            {pendientesCount > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                sourceTab === 'pendientes' ? 'bg-white text-amber-700' : 'bg-amber-600 text-white'
              }`}>
                {pendientesCount}
              </span>
            )}
          </button>
        </div>

        {/* BARRA DE ACCIONES DE COLA DE REEMPLAZO */}
        {sourceTab === 'pendientes' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-900">
              <strong className="font-black">Cola de Etiquetas Actualizadas en Inventario:</strong>{' '}
              Aquí aparecen automáticamente los artículos cuyo precio, descripción o código fue corregido en Modo Admin.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadPendientes(false)}
                className="px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={13} /> Actualizar
              </button>
              <button
                type="button"
                onClick={() => marcarPendientesImpresas(true)}
                disabled={articles.length === 0}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                ✓ Marcar Seleccionadas como Impresas
              </button>
              <button
                type="button"
                onClick={() => marcarPendientesImpresas(false)}
                disabled={articles.length === 0}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Limpiar Cola
              </button>
            </div>
          </div>
        )}

        {/* CONTENIDO SEGÚN LA PESTAÑA COMPRAS (SELECCIÓN MÚLTIPLE DE FACTURAS) */}
        {sourceTab === 'compras' && (
          <div className="space-y-3 pt-2">
            {/* Barra superior de búsqueda, contador y acciones */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Buscar facturas por N° Factura, proveedor o fecha..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
                  value={purchaseSearch}
                  onChange={(e) => setPurchaseSearch(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllPurchases}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                  title="Seleccionar todas las facturas visibles"
                >
                  Seleccionar visibles ({filteredPurchases.length})
                </button>
                {selectedPurchaseIds.length > 0 && (
                  <button
                    type="button"
                    onClick={deselectAllPurchases}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                  >
                    Limpiar ({selectedPurchaseIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPurchasesOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition flex items-center gap-1"
                >
                  {isPurchasesOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {isPurchasesOpen ? 'Ocultar listado' : 'Mostrar listado'}
                </button>

                <button
                  type="button"
                  onClick={() => loadSelectedPurchases()}
                  disabled={loading || selectedPurchaseIds.length === 0}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 flex items-center gap-2 shadow-sm shadow-indigo-600/20"
                >
                  {loading ? <RefreshCw size={14} className="animate-spin" /> : <Truck size={14} />}
                  Cargar Artículos ({selectedPurchaseIds.length})
                </button>
              </div>
            </div>

            {/* Badges de facturas seleccionadas */}
            {selectedPurchaseIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 p-2 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                <span className="text-[11px] font-bold text-indigo-900 px-1">
                  {selectedPurchaseIds.length} factura(s) seleccionada(s):
                </span>
                {purchases
                  .filter((p) => selectedPurchaseIds.includes(p.Id))
                  .map((p) => (
                    <span
                      key={p.Id}
                      className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 text-indigo-800 text-xs font-bold px-2 py-0.5 rounded-lg shadow-2xs"
                    >
                      <span>Factura #{p.NumeroFactura}</span>
                      <span className="text-[10px] text-slate-500 font-normal">({p.ProveedorNombre})</span>
                      <button
                        type="button"
                        onClick={() => toggleSelectPurchase(p.Id)}
                        className="text-slate-400 hover:text-rose-600 transition"
                        title="Quitar"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
              </div>
            )}

            {/* Tabla interactiva con scroll de facturas */}
            {isPurchasesOpen && (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 z-10 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 text-center w-10">
                          <input
                            type="checkbox"
                            checked={
                              filteredPurchases.length > 0 &&
                              filteredPurchases.every((p) => selectedPurchaseIds.includes(p.Id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) selectAllPurchases();
                              else deselectAllPurchases();
                            }}
                            className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                        </th>
                        <th className="py-2.5 px-3">N° Factura</th>
                        <th className="py-2.5 px-3">Proveedor</th>
                        <th className="py-2.5 px-3">Fecha</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredPurchases.map((comp) => {
                        const isSelected = selectedPurchaseIds.includes(comp.Id);
                        return (
                          <tr
                            key={comp.Id}
                            onClick={() => toggleSelectPurchase(comp.Id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-indigo-50/70 hover:bg-indigo-50 font-semibold'
                                : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectPurchase(comp.Id)}
                                className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-indigo-700">
                              #{comp.NumeroFactura}
                            </td>
                            <td className="py-2 px-3 text-slate-800">
                              {comp.ProveedorNombre}
                            </td>
                            <td className="py-2 px-3 text-slate-500">
                              {comp.Fecha}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                              ${Number(comp.Total).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {filteredPurchases.length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No se encontraron facturas con el criterio de búsqueda.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* TABLA Y BUSCADOR DE ARTÍCULOS */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Buscar artículo por nombre o código de barras..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
            {/* Control para aplicar cantidad en lote */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-xl">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Cantidad:</span>
              <NumericInput
                allowDecimals={false}
                value={cantidadLote}
                onChange={(e) => {
                  const val = e.target.value;
                  setCantidadLote(val === '' ? ('' as any) : parseInt(val) || 0);
                }}
                onBlur={() => {
                  if (!cantidadLote || Number(cantidadLote) < 1) setCantidadLote(1);
                }}
                className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center font-mono font-bold text-xs"
              />
              <button
                type="button"
                onClick={aplicarCantidadEnLote}
                className="px-2 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-bold transition flex items-center gap-1"
                title="Asignar esta cantidad a los artículos seleccionados"
              >
                <Copy size={12} />
                Aplicar a selec.
              </button>
            </div>

            <button
              type="button"
              onClick={toggleSelectAll}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 font-bold flex items-center gap-1.5 transition"
            >
              {articles.every((a) => a.selected) ? <CheckSquare size={14} /> : <Square size={14} />}
              {articles.every((a) => a.selected) ? 'Deseleccionar Todos' : 'Seleccionar Todos'}
            </button>

            <span className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg border border-indigo-100 font-bold font-mono">
              Artículos: <strong>{totalArticulosSeleccionados}</strong> | Total Etiquetas: <strong>{labelsToRender.length}</strong>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-50 z-10">
                <th className="py-3 px-4 text-center w-10">
                  <input
                    type="checkbox"
                    checked={articles.length > 0 && articles.every((a) => a.selected)}
                    onChange={toggleSelectAll}
                    className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4 text-center w-28">Cant. Etiquetas</th>
                <th className="py-3 px-4">Descripción</th>
                <th className="py-3 px-4">Código de Barras</th>
                {isMonedaActiva('USD') && (
                  <th className="py-3 px-4 text-right">Precio Venta (USD)</th>
                )}
                {isMonedaActiva('VES') && (
                  <th className="py-3 px-4 text-right">Precio Venta (VES)</th>
                )}
                {isMonedaActiva('COP') && (
                  <th className="py-3 px-4 text-right">Precio Venta (COP)</th>
                )}
                {isMonedaActiva('BRL') && (
                  <th className="py-3 px-4 text-right">Precio Venta (BRL)</th>
                )}
                <th className="py-3 px-4">F. Entrada</th>
                <th className="py-3 px-4">F. Vencimiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredArticles.map((art) => (
                <tr
                  key={art.id}
                  className={`hover:bg-slate-50 transition-colors ${
                    art.selected ? 'bg-indigo-50/20' : 'opacity-50'
                  }`}
                >
                  <td className="py-2.5 px-4 text-center">
                    <input
                      type="checkbox"
                      checked={art.selected}
                      onChange={() => toggleSelectOne(art.id)}
                      className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </td>
                  {/* Selector interactivo de cantidad por artículo */}
                  <td className="py-2.5 px-4 text-center">
                    <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => updateCantidad(art.id, art.cantidad - 1)}
                        className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition"
                        title="Restar 1"
                      >
                        <Minus size={12} />
                      </button>
                      <NumericInput
                        allowDecimals={false}
                        value={art.cantidad}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateCantidad(art.id, val === '' ? ('' as any) : parseInt(val) || 0);
                        }}
                        onBlur={() => {
                          if (!art.cantidad || Number(art.cantidad) < 1) updateCantidad(art.id, 1);
                        }}
                        className="w-11 text-center font-mono font-bold text-xs py-0.5 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => updateCantidad(art.id, art.cantidad + 1)}
                        className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition"
                        title="Sumar 1"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-bold text-slate-800">
                    <div>
                      {art.description}
                      {art.facturaNumero && (
                        <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 ml-2">
                          Fact. #{art.facturaNumero}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-mono font-bold text-indigo-600">
                    {art.code}
                  </td>
                  {isMonedaActiva('USD') && (
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800">
                      ${art.salePriceUSD.toFixed(2)}
                    </td>
                  )}
                  {isMonedaActiva('VES') && (
                    <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-semibold">
                      Bs. {art.priceVES.toFixed(2)}
                    </td>
                  )}
                  {isMonedaActiva('COP') && (
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                      ${Math.round(art.priceCOP).toLocaleString('es-CO')} COP
                    </td>
                  )}
                  {isMonedaActiva('BRL') && (
                    <td className="py-2.5 px-4 text-right font-mono text-amber-700 font-semibold">
                      R$ {art.priceBRL.toFixed(2)}
                    </td>
                  )}
                  <td className="py-2.5 px-4 font-semibold text-slate-500">
                    {formatFechaEntradaDisplay(art.fechaEntrada)}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-600">
                    {formatVencimientoDisplay(art.fechaVencimiento)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredArticles.length === 0 && (
          <div className="p-8 text-center text-slate-400 text-xs font-medium">
            No se encontraron artículos para mostrar.
          </div>
        )}
      </div>

      {/* VISTA PREVIA Y ACCIONES DE IMPRESIÓN / PDF */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-black text-slate-800 tracking-tight">
              Vista Previa de Etiquetas ({labelsToRender.length} a imprimir — {Math.ceil(labelsToRender.length / sheetConfig[tamanoHoja].labelsPerPage) || 1} hoja(s))
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Formato {sheetConfig[tamanoHoja].nombre}: {sheetConfig[tamanoHoja].descripcion} (30mm x 25mm / 3cm x 2.5cm)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Selector rápido de tamaño de hoja */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
              <span className="text-slate-500 px-2 flex items-center gap-1">
                <FileText size={14} className="text-indigo-600" /> Hoja:
              </span>
              {(['letter', 'legal', 'a4'] as TamanoHoja[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTamanoHoja(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    tamanoHoja === t
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  {t === 'letter' ? 'Carta' : t === 'legal' ? 'Oficio' : 'A4'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={generatePDF}
              disabled={labelsToRender.length === 0}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 flex items-center gap-2 shadow-md shadow-indigo-600/20"
            >
              <FileDown size={16} />
              Generar PDF ({labelsToRender.length})
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={labelsToRender.length === 0}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 flex items-center gap-2 shadow-md shadow-emerald-600/20"
            >
              <Printer size={16} />
              Imprimir ({labelsToRender.length})
            </button>
          </div>
        </div>

        {/* GRILLA DE ETIQUETAS EN PANTALLA (3cm x 2.5cm proporción) */}
        <div>
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
            Muestra en Pantalla ({labelsToRender.length} unidades generadas — {sheetConfig[tamanoHoja].nombre})
          </h3>
          <div className="labels-container max-h-80 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200/60">
            {labelsToRender.map((art, idx) => (
              <div key={`${art.id}-${idx}`} className="label">
                {renderLabelContent(art, false)}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECCIÓN OCULTA PARA IMPRESIÓN DIRECTA */}
      <div className="hidden print-section">
        {paginasParaImpresion.map((pageArticles, pageIdx) => (
          <div key={`sheet-page-${pageIdx}`} className={`print-sheet sheet-${tamanoHoja}`}>
            {pageArticles.map((art, idx) => (
              <div key={`${art.id}-${pageIdx}-${idx}`} className="a4-label">
                {renderLabelContent(art, true)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export default EtiquetasPage;
