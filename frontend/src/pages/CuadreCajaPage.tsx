import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import {
  ChevronRight,
  Search,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  Clock,
  User,
  Layers,
  ArrowDownLeft,
  ArrowUpRight,
  Printer,
  FileText,
  AlertTriangle,
  FileCheck2,
  Save,
  Tag,
  Check,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useReactToPrint } from 'react-to-print';

import { useEmpresa } from '../context/EmpresaContext';
import { useCurrency } from '../context/CurrencyContext';
import { descargarYGuardarArchivo } from '../utils/fileDownloader';

type FilaResumen = {
  FormaPago: string;
  Moneda: string;
  EsVuelto: boolean | number;
  TotalMontoMoneda: string | number;
  TotalMontoUSD: string | number;
  Lineas: number;
};

type FilaNeto = {
  formaPago: string;
  moneda: string;
  totalCobrado: number;
  totalVuelto: number;
  montoNeto: number;
  montoNetoUSD: number;
  lineas: number;
};

type DetalleCierreItem = {
  formaPago: string;
  moneda: string;
  montoDeclarado: number;
  montoSistema: number;
  diferencia: number;
  montoUSD: number;
};

const FORMA_LABEL: Record<string, string> = {
  EFECTIVO_BS: 'Efectivo Bolívares (Bs)',
  EFECTIVO_USD: 'Efectivo Dólares ($)',
  EFECTIVO_COP: 'Efectivo Pesos (COP)',
  TARJETA_DEBITO: 'Punto de Venta / Débito',
  TARJETA_CREDITO: 'Tarjeta de Crédito',
  PAGO_MOVIL: 'Pago Móvil',
  TRANSFERENCIA: 'Transferencia Bancaria',
  BIOPAGO: 'BioPago',
  ZELLE: 'Zelle',
  BINANCE: 'Binance Pay',
  CASHEA: 'Cashea',
  NEKI: 'Nequi',
  PIX: 'PIX',
};

function fmt(n: string | number | undefined, decimals = 2) {
  const x = typeof n === 'string' ? parseFloat(n) : Number(n);
  if (!Number.isFinite(x)) return '—';
  return x.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export default function CuadreCajaPage() {
  const { empresa } = useEmpresa();
  const { formatPrecio, monedaDefecto, formatoTicket } = useCurrency();
  const es58 = formatoTicket === '58mm';
  const containerWidth = es58 ? '45mm' : '65mm';
  const fontSizeBase = es58 ? '8.5px' : '10.5px';
  const fontTitle = es58 ? '11.5px' : '13.5px';
  const fontTable = es58 ? '8px' : '10px';
  const fontSub = es58 ? '7.5px' : '8.5px';

  const hoy = new Date().toISOString().slice(0, 10);
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [sesionFiltro, setSesionFiltro] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [resumen, setResumen] = useState<FilaResumen[]>([]);
  const [netoPorForma, setNetoPorForma] = useState<FilaNeto[]>([]);
  const [sesionInfo, setSesionInfo] = useState<any>(null);
  const [sesionesEnRango, setSesionesEnRango] = useState<any[]>([]);
  const [totalesVenta, setTotalesVenta] = useState<any>(null);
  const [ventasConDescuento, setVentasConDescuento] = useState<any[]>([]);
  const [tabVista, setTabVista] = useState<'neto' | 'detalle' | 'descuentos'>('neto');

  // Estado del formulario de auditoría del supervisor
  const [estadoAuditoria, setEstadoAuditoria] = useState<'PENDIENTE' | 'CONFORME' | 'CON_FALTANTE' | 'CON_SOBRANTE' | 'PAGOS_CRUZADOS' | 'EN_REVISION'>('CONFORME');
  const [observacionesSupervisor, setObservacionesSupervisor] = useState('');
  const [montoRecibidoFisico, setMontoRecibidoFisico] = useState<string>('');
  const [guardandoAuditoria, setGuardandoAuditoria] = useState(false);
  const [generandoPDF, setGenerandoPDF] = useState(false);
  const [notificacionAuditoria, setNotificacionAuditoria] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  // Referencia para impresión de ticket térmico de auditoría
  const ticketRef = useRef<HTMLDivElement>(null);
  const handlePrintTicket = useReactToPrint({
    contentRef: ticketRef,
    documentTitle: `Ticket_Arqueo_Turno_${sesionInfo?.Id || 'Turno'}`,
  });

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const params: any = {};
      if (sesionFiltro.trim()) {
        params.sesionCajaId = parseInt(sesionFiltro.trim());
      } else {
        params.desde = desde;
        params.hasta = hasta;
      }

      const res = await api.get('/ventas/cuadre-caja', { params });
      setResumen(res.data.resumen || []);
      setNetoPorForma(res.data.netoPorForma || []);
      setSesionInfo(res.data.sesion || null);
      setSesionesEnRango(res.data.sesionesEnRango || []);
      setTotalesVenta(res.data.totalesVenta || null);
      setVentasConDescuento(res.data.ventasConDescuento || []);
    } catch (e: any) {
      setError(
        e.response?.data?.mensaje ||
          e.response?.data?.error ||
          e.message ||
          'Error al realizar la consulta'
      );
      setResumen([]);
      setNetoPorForma([]);
      setSesionInfo(null);
      setSesionesEnRango([]);
      setTotalesVenta(null);
      setVentasConDescuento([]);
    } finally {
      setCargando(false);
    }
  };

  // Cargar datos automáticamente al abrir la página
  useEffect(() => {
    cargar();
  }, []);

  // Seleccionar o deseleccionar un turno específico para auditar
  const seleccionarSesion = async (id: number | null) => {
    setCargando(true);
    setError(null);
    if (!id) {
      setSesionFiltro('');
      try {
        const res = await api.get('/ventas/cuadre-caja', { params: { desde, hasta } });
        setResumen(res.data.resumen || []);
        setNetoPorForma(res.data.netoPorForma || []);
        setSesionInfo(null);
        setSesionesEnRango(res.data.sesionesEnRango || []);
        setTotalesVenta(res.data.totalesVenta || null);
        setVentasConDescuento(res.data.ventasConDescuento || []);
      } catch (err: any) {
        setError(err.response?.data?.mensaje || 'Error al cargar datos del período');
      } finally {
        setCargando(false);
      }
      return;
    }

    setSesionFiltro(String(id));
    try {
      const res = await api.get('/ventas/cuadre-caja', { params: { sesionCajaId: id } });
      setResumen(res.data.resumen || []);
      setNetoPorForma(res.data.netoPorForma || []);
      setSesionInfo(res.data.sesion || null);
      if (res.data.sesionesEnRango && res.data.sesionesEnRango.length > 0) {
        setSesionesEnRango(res.data.sesionesEnRango);
      }
      setTotalesVenta(res.data.totalesVenta || null);
      setVentasConDescuento(res.data.ventasConDescuento || []);
    } catch (err: any) {
      setError(err.response?.data?.mensaje || 'Error al cargar el turno de caja');
    } finally {
      setCargando(false);
    }
  };

  // Inicializar campos de auditoría cuando se cargue un turno
  useEffect(() => {
    if (sesionInfo) {
      setEstadoAuditoria(sesionInfo.EstadoAuditoria || 'CONFORME');
      setObservacionesSupervisor(sesionInfo.ObservacionesSupervisor || '');
      setMontoRecibidoFisico(
        sesionInfo.MontoRecibidoFisico !== null && sesionInfo.MontoRecibidoFisico !== undefined
          ? String(sesionInfo.MontoRecibidoFisico)
          : sesionInfo.MontoFinal !== null && sesionInfo.MontoFinal !== undefined
          ? String(Number(sesionInfo.MontoFinal).toFixed(2))
          : ''
      );
    }
  }, [sesionInfo]);

  // Análisis inteligente de pagos cruzados (ej. sobrante en un método que compensa faltante en otro)
  const analisisPagosCruzados = useMemo(() => {
    if (!sesionInfo?.DetalleCierre || !Array.isArray(sesionInfo.DetalleCierre)) return null;
    const items = sesionInfo.DetalleCierre as DetalleCierreItem[];
    const sobrantes = items.filter((d) => d.diferencia > 0.001);
    const faltantes = items.filter((d) => d.diferencia < -0.001);

    if (sobrantes.length === 0 || faltantes.length === 0) return null;

    const diferenciaTotalUSD = items.reduce((acc, d) => {
      const factorUSD = d.montoDeclarado > 0 && d.montoUSD > 0 ? d.montoUSD / d.montoDeclarado : 1;
      return acc + d.diferencia * factorUSD;
    }, 0);

    const esCompensado = Math.abs(diferenciaTotalUSD) < 2.0;

    return {
      detectado: true,
      esCompensado,
      sobrantesTexto: sobrantes.map(s => `${FORMA_LABEL[s.formaPago] || s.formaPago} (+${fmt(s.diferencia)} ${s.moneda})`).join(', '),
      faltantesTexto: faltantes.map(f => `${FORMA_LABEL[f.formaPago] || f.formaPago} (${fmt(f.diferencia)} ${f.moneda})`).join(', '),
      diferenciaTotalUSD: Number(diferenciaTotalUSD.toFixed(2))
    };
  }, [sesionInfo?.DetalleCierre]);

  // Guardar auditoría del supervisor
  const handleGuardarAuditoria = async () => {
    if (!sesionInfo?.Id) return;
    setGuardandoAuditoria(true);
    setNotificacionAuditoria(null);
    try {
      await api.post('/cajas/auditar', {
        sesionId: sesionInfo.Id,
        estadoAuditoria,
        observacionesSupervisor,
        montoRecibidoFisico: montoRecibidoFisico !== '' ? parseFloat(montoRecibidoFisico) : null,
      });
      setNotificacionAuditoria({
        tipo: 'success',
        texto: `Auditoría y observaciones guardadas exitosamente para el turno #${sesionInfo.Id}.`,
      });
      // Recargar sesión para actualizar datos de auditoría
      const res = await api.get('/ventas/cuadre-caja', { params: { sesionCajaId: sesionInfo.Id } });
      setSesionInfo(res.data.sesion || null);
    } catch (e: any) {
      setNotificacionAuditoria({
        tipo: 'error',
        texto: e.response?.data?.mensaje || e.message || 'Error al guardar la auditoría',
      });
    } finally {
      setGuardandoAuditoria(false);
    }
  };

  // Cálculos de totales consolidados para pantalla, PDF y ticket térmico
  const netoUsd = resumen.reduce((acc, r) => {
    const u =
      typeof r.TotalMontoUSD === 'string'
        ? parseFloat(r.TotalMontoUSD)
        : Number(r.TotalMontoUSD);
    if (!Number.isFinite(u)) return acc;
    const esV = r.EsVuelto === true || r.EsVuelto === 1;
    return acc + (esV ? -u : u);
  }, 0);

  const totalCobrosUSD = resumen
    .filter((r) => r.EsVuelto !== true && r.EsVuelto !== 1)
    .reduce((acc, r) => acc + (parseFloat(String(r.TotalMontoUSD)) || 0), 0);

  const totalVueltosUSD = resumen
    .filter((r) => r.EsVuelto === true || r.EsVuelto === 1)
    .reduce((acc, r) => acc + (parseFloat(String(r.TotalMontoUSD)) || 0), 0);

  const cobradoUsd = totalCobrosUSD;
  const vueltoUsd = totalVueltosUSD;

  // Exportar Acta Oficial de Arqueo y Cierre en PDF (Tamaño Carta para archivo físico)
  const exportarActaPDF = async () => {
    if (!sesionInfo && resumen.length === 0) return;
    setGenerandoPDF(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

      // Encabezado institucional
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(empresa?.Nombre || 'SISTEMA DE VENTAS', 14, 15);

      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`RIF: ${empresa?.Rif || 'N/A'}   |   Teléfono: ${empresa?.Telefono || 'N/A'}`, 14, 20);
      doc.text(`Dirección: ${empresa?.Direccion || 'N/A'}`, 14, 24);

      doc.setDrawColor(200, 200, 200);
      doc.line(14, 26.5, 202, 26.5);

      if (sesionInfo) {
        // Título del Acta Individual por Turno
        doc.setFontSize(12.5);
        doc.setFont('helvetica', 'bold');
        doc.text('ACTA OFICIAL DE ARQUEO Y CIERRE DE CAJA', 14, 33);

        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.text(`AUDITORÍA FÍSICA Y CONTROL DE INGRESOS PARA ARCHIVO CONTABLE   |   Generado el: ${new Date().toLocaleString()}`, 14, 37.5);

        // Bloque de información del turno
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(14, 41, 188, 24, 2, 2, 'F');
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(14, 41, 188, 24, 2, 2, 'S');

        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('DATOS DEL TURNO Y CAJERO:', 17, 46);

        doc.setFont('helvetica', 'normal');
        doc.text(`• N° Turno / Sesión: #${sesionInfo.Id}`, 17, 51);
        doc.text(`• Cajero: ${sesionInfo.Usuario} ${sesionInfo.CajeroNombre ? `(${sesionInfo.CajeroNombre})` : ''}`, 17, 56);
        doc.text(`• Apertura: ${new Date(sesionInfo.FechaApertura).toLocaleString()}`, 17, 61);

        doc.text(`• Cierre: ${sesionInfo.FechaCierre ? new Date(sesionInfo.FechaCierre).toLocaleString() : 'En curso'}`, 78, 51);
        doc.text(`• Base Inicial: $${fmt(sesionInfo.MontoInicial)} USD`, 78, 56);
        doc.text(`• Total Declarado por Cajero: $${fmt(sesionInfo.MontoFinal)} USD`, 78, 61);

        doc.setFont('helvetica', 'bold');
        doc.text(`• Estado Auditoría: ${estadoAuditoria}`, 140, 51);
        doc.text(`• Real Recibido: $${fmt(montoRecibidoFisico || sesionInfo.MontoFinal)} USD`, 140, 56);
        doc.text(`• Auditor: ${sesionInfo.AuditorUsuario || 'Supervisor en Turno'}`, 140, 61);

        // Tabla de Desglose Declarado vs Sistema
        const detalleRows = Array.isArray(sesionInfo.DetalleCierre)
          ? sesionInfo.DetalleCierre.map((d: DetalleCierreItem, idx: number) => {
              const formaLabel = FORMA_LABEL[d.formaPago] || d.formaPago;
              const esCero = Math.abs(d.diferencia) < 0.001;
              const esSobrante = d.diferencia > 0.001;
              const difTexto = esCero
                ? 'Exacto ($0.00)'
                : esSobrante
                ? `+${fmt(d.diferencia)} (Sobrante)`
                : `${fmt(d.diferencia)} (Faltante)`;
              return [
                idx + 1,
                formaLabel,
                d.moneda,
                fmt(d.montoSistema),
                fmt(d.montoDeclarado),
                difTexto,
              ];
            })
          : [];

        autoTable(doc, {
          startY: 68,
          head: [['#', 'Forma de Pago', 'Moneda', 'Monto Sistema', 'Declarado Cajero', 'Diferencia']],
          body: detalleRows,
          headStyles: { fillColor: [79, 70, 229], textColor: 255, fontSize: 8, fontStyle: 'bold' },
          styles: { fontSize: 7.5, cellPadding: 2 },
          alternateRowStyles: { fillColor: [248, 250, 252] },
        });

        let currentY = (doc as any).lastAutoTable.finalY + 5;

        // Alerta de Pagos Cruzados si existen
        if (analisisPagosCruzados?.detectado) {
          doc.setFillColor(254, 243, 199);
          doc.roundedRect(14, currentY, 188, 12, 1.5, 1.5, 'F');
          doc.setDrawColor(245, 158, 11);
          doc.roundedRect(14, currentY, 188, 12, 1.5, 1.5, 'S');

          doc.setFontSize(7.5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(146, 64, 14);
          doc.text('AVISO DE PAGOS CRUZADOS:', 17, currentY + 4.5);
          doc.setFont('helvetica', 'normal');
          doc.text(
            `Sobrantes en: ${analisisPagosCruzados.sobrantesTexto}  |  Faltantes en: ${analisisPagosCruzados.faltantesTexto}`,
            17,
            currentY + 8.5
          );
          doc.setTextColor(0, 0, 0);
          currentY += 15;
        }

        // Cuadro de Observaciones del Supervisor
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(14, currentY, 188, 24, 2, 2, 'F');
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(14, currentY, 188, 24, 2, 2, 'S');

        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('OBSERVACIONES Y NOTAS DEL SUPERVISOR / AUDITOR DE CAJA:', 17, currentY + 5);

        doc.setFont('helvetica', 'normal');
        const obsText = observacionesSupervisor.trim() || 'Sin novedades ni observaciones reportadas. Entrega física y comprobantes validados conforme.';
        const splitObs = doc.splitTextToSize(obsText, 182);
        doc.text(splitObs, 17, currentY + 10);

        currentY += 30;

        // Bloque de Firmas y Responsabilidades
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('CONSTANCIA DE CONFORMIDAD Y RESPONSABILIDAD:', 14, currentY);

        currentY += 7;

        const firmaBoxWidth = 58;
        // 1. Cajero
        doc.line(14, currentY + 14, 14 + firmaBoxWidth, currentY + 14);
        doc.text('CAJERO (DECLARA Y ENTREGA)', 14, currentY + 18);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text(`Nombre: ${sesionInfo.Usuario} ${sesionInfo.CajeroNombre ? `(${sesionInfo.CajeroNombre})` : ''}`, 14, currentY + 22);
        doc.text('Firma y Cédula:', 14, currentY + 26);

        // 2. Supervisor
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.line(79, currentY + 14, 79 + firmaBoxWidth, currentY + 14);
        doc.text('SUPERVISOR (AUDITA Y RECIBE)', 79, currentY + 18);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text(`Nombre: ${sesionInfo.AuditorUsuario || 'Supervisor Receptor'}`, 79, currentY + 22);
        doc.text('Firma y Cédula:', 79, currentY + 26);

        // 3. Gerencia
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.line(144, currentY + 14, 144 + firmaBoxWidth, currentY + 14);
        doc.text('GERENCIA / ADMINISTRACIÓN', 144, currentY + 18);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text('Vo.Bo. Contable y Archivo', 144, currentY + 22);
        doc.text('Firma y Sello:', 144, currentY + 26);

        const base64 = doc.output('datauristring').split(',')[1];
        const fileName = `acta_arqueo_caja_turno_${sesionInfo.Id}_${new Date().toISOString().slice(0, 10)}.pdf`;
        await descargarYGuardarArchivo(fileName, base64, true);

        setNotificacionAuditoria({
          tipo: 'success',
          texto: `Acta de arqueo guardada exitosamente en Descargas: ${fileName}`,
        });
      } else {
        // ACTA CONSOLIDADA DEL PERÍODO
        doc.setFontSize(12.5);
        doc.setFont('helvetica', 'bold');
        doc.text('ACTA OFICIAL DE CUADRE Y CONSOLIDACIÓN DE CAJA', 14, 33);

        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.text(`INFORME DE INGRESOS Y MEDIOS DE PAGO   |   Período: ${desde} al ${hasta}   |   Generado el: ${new Date().toLocaleString()}`, 14, 37.5);

        // Bloque de resumen
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(14, 41, 188, 22, 2, 2, 'F');
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(14, 41, 188, 22, 2, 2, 'S');

        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('RESUMEN GENERAL DEL PERÍODO:', 17, 46);

        doc.setFont('helvetica', 'normal');
        doc.text(`• Total Facturas: ${totalesVenta?.totalFacturas || 0}`, 17, 51);
        doc.text(`• Ventas Netas: $${fmt(totalesVenta?.totalVentasNetasUSD)} USD`, 17, 56);

        doc.text(`• Total Cobrado: $${fmt(cobradoUsd)} USD`, 78, 51);
        doc.text(`• Vueltos Entregados: $${fmt(vueltoUsd)} USD`, 78, 56);

        doc.setFont('helvetica', 'bold');
        doc.text(`• NETO EN CAJA: $${fmt(netoUsd)} USD`, 140, 51);
        doc.text(`• Descuentos: $${fmt(totalesVenta?.totalDescuentosUSD)} USD`, 140, 56);

        // Tabla neta por forma de pago
        const netoRows = netoPorForma.map((n, idx) => [
          idx + 1,
          FORMA_LABEL[n.formaPago] || n.formaPago,
          n.moneda,
          fmt(n.totalCobrado),
          fmt(n.totalVuelto),
          fmt(n.montoNeto),
          `$${fmt(n.montoNetoUSD)}`,
          n.lineas,
        ]);

        autoTable(doc, {
          startY: 67,
          head: [['#', 'Forma de Pago', 'Moneda', 'Cobrado', 'Vuelto', 'Neto Moneda', 'Neto USD', 'Trans.']],
          body: netoRows,
          headStyles: { fillColor: [79, 70, 229], textColor: 255, fontSize: 8, fontStyle: 'bold' },
          styles: { fontSize: 7.5, cellPadding: 2 },
          alternateRowStyles: { fillColor: [248, 250, 252] },
        });

        let currentY = (doc as any).lastAutoTable.finalY + 8;

        // Si hay turnos en el rango, listarlos
        if (sesionesEnRango.length > 0) {
          doc.setFontSize(8);
          doc.setFont('helvetica', 'bold');
          doc.text(`TURNOS REGISTRADOS EN EL PERÍODO (${sesionesEnRango.length}):`, 14, currentY);
          currentY += 4;

          const turnosRows = sesionesEnRango.map((s) => [
            `#${s.Id}`,
            s.CajeroNombre || s.Usuario,
            new Date(s.FechaApertura).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }),
            s.FechaCierre ? new Date(s.FechaCierre).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Abierta',
            s.Estado,
            `$${fmt(s.MontoFinal)} USD`,
            s.EstadoAuditoria || 'PENDIENTE',
          ]);

          autoTable(doc, {
            startY: currentY,
            head: [['Turno', 'Cajero', 'Apertura', 'Cierre', 'Estado', 'Declarado', 'Auditoría']],
            body: turnosRows,
            headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
            styles: { fontSize: 7, cellPadding: 1.5 },
          });

          currentY = (doc as any).lastAutoTable.finalY + 12;
        }

        if (currentY > 230) {
          doc.addPage();
          currentY = 25;
        }

        // Firmas consolidadas
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('CONSTANCIA DE CONFORMIDAD Y CIERRE DEL PERÍODO:', 14, currentY);

        currentY += 7;
        const firmaBoxWidth = 85;
        doc.line(14, currentY + 15, 14 + firmaBoxWidth, currentY + 15);
        doc.text('SUPERVISOR / AUDITOR RESPONSABLE', 14, currentY + 19);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text('Firma y Cédula:', 14, currentY + 23);

        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.line(115, currentY + 15, 115 + firmaBoxWidth, currentY + 15);
        doc.text('GERENCIA / ADMINISTRACIÓN GENERAL', 115, currentY + 19);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text('Vo.Bo. Contable y Sello:', 115, currentY + 23);

        const base64 = doc.output('datauristring').split(',')[1];
        const fileName = `cuadre_caja_periodo_${desde}_al_${hasta}.pdf`;
        await descargarYGuardarArchivo(fileName, base64, true);

        setNotificacionAuditoria({
          tipo: 'success',
          texto: `Acta consolidada guardada exitosamente en Descargas: ${fileName}`,
        });
      }
      setTimeout(() => setNotificacionAuditoria(null), 5000);
    } catch (err: any) {
      console.error('Error al exportar acta PDF:', err);
      setNotificacionAuditoria({
        tipo: 'error',
        texto: 'No se pudo generar el acta en PDF.',
      });
    } finally {
      setGenerandoPDF(false);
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
            <span className="text-slate-700">Cuadre de Caja</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <Wallet size={24} className="text-indigo-600" />
            Cuadre de Caja y Arqueo
          </h1>
        </div>

        {resumen.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2">
              <span>Total Neto Estimado ({monedaDefecto}):</span>
              <span className="text-sm font-black">{formatPrecio(netoUsd)}</span>
            </div>

            <button
              type="button"
              onClick={exportarActaPDF}
              disabled={generandoPDF}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
              title="Generar Acta formal en PDF tamaño carta"
            >
              <FileText size={15} />
              <span>{generandoPDF ? 'Generando PDF...' : sesionInfo ? 'Imprimir Acta Turno' : 'Imprimir Acta Período'}</span>
            </button>

            <button
              type="button"
              onClick={() => handlePrintTicket()}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border border-slate-200"
              title="Imprimir ticket en impresora térmica"
            >
              <Printer size={15} />
              <span>Ticket Térmico</span>
            </button>
          </div>
        )}
      </div>

      {/* FILTER BAR & TURNO SELECTOR */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
            Fecha Desde
          </label>
          <input
            type="date"
            disabled={Boolean(sesionFiltro.trim())}
            className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-40"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
            Fecha Hasta
          </label>
          <input
            type="date"
            disabled={Boolean(sesionFiltro.trim())}
            className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-40"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
            Turno / Sesión a Auditar
          </label>
          <select
            className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 min-w-[220px]"
            value={sesionFiltro}
            onChange={(e) => {
              const val = e.target.value;
              seleccionarSesion(val ? parseInt(val) : null);
            }}
          >
            <option value="">📊 Consolidado General (Rango de fechas)</option>
            {sesionesEnRango.map((s) => (
              <option key={s.Id} value={String(s.Id)}>
                Turno #{s.Id} — {s.CajeroNombre || s.Usuario} ({s.Estado}) {s.EstadoAuditoria ? `[${s.EstadoAuditoria}]` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
            O Escribe N° Turno
          </label>
          <input
            type="number"
            placeholder="Ej: 1005"
            className="w-28 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            value={sesionFiltro}
            onChange={(e) => setSesionFiltro(e.target.value)}
          />
        </div>

        <button
          type="button"
          onClick={cargar}
          disabled={cargando}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow-md shadow-indigo-500/20 transition-all active:scale-95 disabled:opacity-50"
        >
          <Search size={15} />
          {cargando ? 'Consultando...' : 'Consultar'}
        </button>

        {sesionFiltro && (
          <button
            type="button"
            onClick={() => seleccionarSesion(null)}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 transition-all"
          >
            <span>Ver Consolidado</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl text-xs font-bold flex items-center gap-2">
          <ShieldCheck size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* LISTADO DE TURNOS DE CAJA EN EL PERÍODO (SI NO SE HA SELECCIONADO UNO ESPECÍFICO) */}
      {!sesionFiltro && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Clock size={16} className="text-indigo-600" />
                <span>Auditoría de Turnos de Caja en el Período ({sesionesEnRango.length} Detectados)</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Haz clic en cualquier turno para auditar su arqueo ciego, registrar notas de faltantes/sobrantes y generar su acta formal con firmas.
              </p>
            </div>
            {sesionesEnRango.length > 0 && (
              <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg">
                Selecciona un turno abajo ↓
              </span>
            )}
          </div>

          {sesionesEnRango.length === 0 ? (
            <div className="p-6 text-center text-slate-400 text-xs font-medium bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
              No se detectaron turnos de caja en este rango de fechas. Si deseas auditar un turno antiguo, escribe su número arriba y pulsa "Consultar".
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {sesionesEnRango.map((s) => {
                const auditEstado = s.EstadoAuditoria || 'PENDIENTE';
                const esConforme = auditEstado === 'CONFORME';
                const esFaltante = auditEstado === 'CON_FALTANTE';
                const esCruzado = auditEstado === 'PAGOS_CRUZADOS';
                return (
                  <div
                    key={s.Id}
                    onClick={() => seleccionarSesion(s.Id)}
                    className="p-4 rounded-xl border border-slate-200 hover:border-indigo-500 hover:shadow-md cursor-pointer transition-all bg-gradient-to-br from-white to-slate-50/60 hover:to-indigo-50/30 flex flex-col justify-between gap-3 group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-indigo-600 text-sm group-hover:scale-105 transition-transform">
                            Turno #{s.Id}
                          </span>
                          <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${s.Estado === 'Cerrada' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-800'}`}>
                            {s.Estado}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-700 mt-1 flex items-center gap-1">
                          <User size={12} className="text-slate-400" />
                          <span>{s.CajeroNombre || s.Usuario}</span>
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Apertura: {new Date(s.FechaApertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {s.FechaCierre && ` • Cierre: ${new Date(s.FechaCierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                        </p>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          esConforme
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : esFaltante
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : esCruzado
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {auditEstado}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono pt-2.5 border-t border-slate-100 text-slate-500">
                      <span>Declarado:</span>
                      <span className="font-bold text-slate-800">
                        {s.MontoFinal !== null && s.MontoFinal !== undefined ? `$${Number(s.MontoFinal).toFixed(2)} USD` : 'En curso'}
                      </span>
                    </div>

                    <div className="pt-1">
                      <span className="w-full py-1.5 bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-700 text-center rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors">
                        Auditar Turno #{s.Id} →
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SESION INFO CARD SI SE CONSULTÓ UNA SESIÓN */}
      {sesionInfo && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black text-sm">
                #{sesionInfo.Id}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-black text-base text-slate-800">
                    Turno de Caja #{sesionInfo.Id} — {sesionInfo.Estado}
                  </h3>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                      estadoAuditoria === 'CONFORME'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : estadoAuditoria === 'CON_FALTANTE'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : estadoAuditoria === 'PAGOS_CRUZADOS'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    Auditoría: {estadoAuditoria}
                  </span>
                </div>
                <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="flex items-center gap-1">
                    <User size={13} />
                    Cajero: <strong>{sesionInfo.Usuario || 'Usuario'}</strong> {sesionInfo.CajeroNombre && `(${sesionInfo.CajeroNombre})`}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock size={13} />
                    Apertura: {new Date(sesionInfo.FechaApertura).toLocaleString()}
                    {sesionInfo.FechaCierre && ` — Cierre: ${new Date(sesionInfo.FechaCierre).toLocaleString()}`}
                  </span>
                </p>
              </div>
            </div>

            {/* BOTONES DE IMPRESIÓN Y ACCIONES RÁPIDAS */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportarActaPDF}
                disabled={generandoPDF}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                title="Generar Acta formal tamaño carta para archivo contable y firmas"
              >
                <FileText size={15} />
                <span>{generandoPDF ? 'Generando PDF...' : 'Imprimir Acta (Carta)'}</span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintTicket()}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border border-slate-200"
                title="Imprimir ticket térmico para adjuntar a los comprobantes físicos"
              >
                <Printer size={15} />
                <span>Ticket Térmico</span>
              </button>

              {sesionFiltro && (
                <button
                  type="button"
                  onClick={() => {
                    setSesionFiltro('');
                    cargar();
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1 transition"
                  title="Volver al resumen general"
                >
                  <RotateCcw size={14} />
                  <span>Ver Todos</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/60 text-xs font-mono">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Base Inicial:</span>
              <span className="font-bold text-slate-700">${Number(sesionInfo.MontoInicial || 0).toFixed(2)} USD</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Total Declarado:</span>
              <span className="font-black text-emerald-600">${Number(sesionInfo.MontoFinal || 0).toFixed(2)} USD</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Real Recibido:</span>
              <span className="font-black text-indigo-700">${fmt(montoRecibidoFisico || sesionInfo.MontoFinal)} USD</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Supervisor / Auditor:</span>
              <span className="font-bold text-slate-700 truncate block">
                {sesionInfo.AuditorUsuario || 'Pendiente'}
              </span>
            </div>
          </div>

          {/* TABLA DE DESGLOSE DECLARADO POR EL CAJERO (SI EXISTE) */}
          {Array.isArray(sesionInfo.DetalleCierre) && sesionInfo.DetalleCierre.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2.5 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-emerald-600" />
                <span>Arqueo Reportado por el Cajero (Declarado vs Sistema)</span>
              </h4>
              <div className="border border-slate-200/80 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase">
                      <th className="py-2.5 px-4">Forma de Pago</th>
                      <th className="py-2.5 px-4">Moneda</th>
                      <th className="py-2.5 px-4 text-right">Monto Declarado</th>
                      <th className="py-2.5 px-4 text-right">Monto en Sistema</th>
                      <th className="py-2.5 px-4 text-right">Diferencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sesionInfo.DetalleCierre.map((d: DetalleCierreItem, idx: number) => {
                      const esCero = Math.abs(d.diferencia) < 0.001;
                      const esSobrante = d.diferencia > 0.001;
                      return (
                        <tr key={idx} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-4 font-bold text-slate-700">
                            {FORMA_LABEL[d.formaPago] || d.formaPago}
                          </td>
                          <td className="py-2.5 px-4 font-mono font-bold text-indigo-600">
                            {d.moneda}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800">
                            {fmt(d.montoDeclarado)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                            {fmt(d.montoSistema)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold">
                            {esCero ? (
                              <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
                                Exacto
                              </span>
                            ) : esSobrante ? (
                              <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded text-[11px]">
                                +{fmt(d.diferencia)} (Sobrante)
                              </span>
                            ) : (
                              <span className="text-rose-600 bg-rose-50 px-2 py-0.5 rounded text-[11px]">
                                {fmt(d.diferencia)} (Faltante)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ANÁLISIS AUTOMÁTICO DE PAGOS CRUZADOS */}
          {analisisPagosCruzados?.detectado && (
            <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-amber-800 font-bold">
                  <Sparkles size={16} className="text-amber-600" />
                  <span>Posible Pago Cruzado Detectado</span>
                </div>
                {analisisPagosCruzados.esCompensado && (
                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                    Diferencia global balanceada: ${analisisPagosCruzados.diferenciaTotalUSD} USD
                  </span>
                )}
              </div>
              <p className="text-amber-900 leading-relaxed">
                El arqueo reporta métodos con faltantes y otros con sobrantes que se compensan. Es muy probable que el cajero haya cobrado un monto en tarjeta o pago móvil y lo haya registrado como efectivo (o viceversa).
              </p>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-amber-950">
                <span className="bg-amber-100/80 px-2.5 py-1 rounded-lg border border-amber-200">
                  Sobrantes: {analisisPagosCruzados.sobrantesTexto}
                </span>
                <span className="bg-amber-100/80 px-2.5 py-1 rounded-lg border border-amber-200">
                  Faltantes: {analisisPagosCruzados.faltantesTexto}
                </span>
              </div>
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEstadoAuditoria('PAGOS_CRUZADOS');
                    const textoCruzado = `Pagos cruzados detectados: Sobrantes en (${analisisPagosCruzados.sobrantesTexto}) que compensan faltantes en (${analisisPagosCruzados.faltantesTexto}).`;
                    setObservacionesSupervisor((prev) => (prev ? `${prev}\n${textoCruzado}` : textoCruzado));
                  }}
                  className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px] transition shadow-xs"
                >
                  Clasificar como Pagos Cruzados e Insertar Nota
                </button>
              </div>
            </div>
          )}

          {/* FORMULARIO DE AUDITORÍA Y OBSERVACIONES DEL SUPERVISOR */}
          <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 pb-3">
              <div>
                <h4 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <FileCheck2 size={18} className="text-indigo-600" />
                  Auditoría y Observaciones del Supervisor
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Registra faltantes, sobrantes, comprobantes o pagos cruzados para archivo y contabilidad.
                </p>
              </div>

              {sesionInfo.AuditadoPorUsuarioId && (
                <div className="text-[11px] bg-indigo-50 border border-indigo-200 text-indigo-800 px-3 py-1 rounded-xl font-medium">
                  Última auditoría por: <strong className="font-bold">{sesionInfo.AuditorUsuario || 'Supervisor'}</strong>{' '}
                  {sesionInfo.FechaAuditoria && `el ${new Date(sesionInfo.FechaAuditoria).toLocaleString()}`}
                </div>
              )}
            </div>

            {notificacionAuditoria && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  notificacionAuditoria.tipo === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {notificacionAuditoria.tipo === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                <span>{notificacionAuditoria.texto}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Estado de Auditoría del Turno
                </label>
                <select
                  value={estadoAuditoria}
                  onChange={(e) => setEstadoAuditoria(e.target.value as any)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="CONFORME">🟢 CONFORME / CUADRADO (Sin diferencias)</option>
                  <option value="CON_FALTANTE">🔴 CON FALTANTE (Cajero entregó de menos)</option>
                  <option value="CON_SOBRANTE">🔵 CON SOBRANTE (Excedente de caja)</option>
                  <option value="PAGOS_CRUZADOS">🟡 PAGOS CRUZADOS (Error de método de cobro)</option>
                  <option value="EN_REVISION">⚪ EN REVISIÓN (Pendiente por validar en banco)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Monto Físico Real Recibido en Caja (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Ej: 145.50"
                  value={montoRecibidoFisico}
                  onChange={(e) => setMontoRecibidoFisico(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Declarado por cajero: ${fmt(sesionInfo.MontoFinal)} USD
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Notas y Justificaciones de la Auditoría
              </label>
              <textarea
                rows={3}
                placeholder="Escribe aquí las observaciones del arqueo: faltantes justificados o injustificados, comprobantes no entregados, billetes deteriorados cambiados, etc..."
                value={observacionesSupervisor}
                onChange={(e) => setObservacionesSupervisor(e.target.value)}
                className="w-full p-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 resize-y"
              />

              {/* Botones de sugerencias rápidas */}
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Rápidos:</span>
                {[
                  'Vouchers completos y validados con cierre de lote.',
                  'Pagos cruzados comprobados con facturas del turno.',
                  'Faltante reportado y aceptado por el cajero.',
                  'Sobrante justificado por cambio no reclamado.',
                  'Billetes deteriorados recibidos para canje bancario.',
                ].map((txt) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => {
                      setObservacionesSupervisor((prev) => (prev ? `${prev}\n• ${txt}` : `• ${txt}`));
                    }}
                    className="px-2 py-0.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-[10px] font-semibold text-slate-600 transition"
                  >
                    + {txt}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={handleGuardarAuditoria}
                disabled={guardandoAuditoria}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm shadow-indigo-600/20 transition-all disabled:opacity-50"
              >
                <Save size={15} />
                {guardandoAuditoria ? 'Guardando...' : 'Guardar Auditoría del Turno'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportarActaPDF}
                  disabled={generandoPDF}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all"
                  title="Generar Acta formal tamaño carta para archivo contable y firmas"
                >
                  <FileText size={15} />
                  {generandoPDF ? 'Generando PDF...' : 'Imprimir Acta de Arqueo (Carta / PDF)'}
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintTicket()}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 transition-all border border-slate-200"
                  title="Imprimir ticket de auditoría en impresora térmica"
                >
                  <Printer size={15} />
                  Ticket Térmico
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUMMARY STATS (NETO, COBROS, VUELTOS, DESCUENTOS) */}
      {resumen.length > 0 && (
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${(totalesVenta?.totalDescuentosUSD || 0) > 0 ? 'lg:grid-cols-5' : 'lg:grid-cols-3'} gap-4`}>
          {totalesVenta && (
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Total Facturado Neto
                </span>
                <span className="text-xl font-black font-mono text-emerald-600">
                  ${fmt(totalesVenta.totalVentasNetasUSD)}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {totalesVenta.totalFacturas} facturas
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 size={20} />
              </div>
            </div>
          )}

          {(totalesVenta?.totalDescuentosUSD || 0) > 0 && (
            <div className="bg-amber-50/50 p-4 rounded-2xl border border-amber-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">
                  Descuentos Otorgados
                </span>
                <span className="text-xl font-black font-mono text-rose-600">
                  -${fmt(totalesVenta.totalDescuentosUSD)}
                </span>
                <span className="text-[10px] text-amber-700 block mt-0.5">
                  {totalesVenta.facturasConDescuento} fact. con desc.
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-sm">
                🏷️
              </div>
            </div>
          )}

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Total Cobrado (USD)
              </span>
              <span className="text-xl font-black font-mono text-emerald-600">
                ${fmt(totalCobrosUSD)}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ArrowDownLeft size={20} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Vueltos Entregados (USD)
              </span>
              <span className="text-xl font-black font-mono text-rose-600">
                ${fmt(totalVueltosUSD)}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <ArrowUpRight size={20} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Neto en Caja (USD)
              </span>
              <span className="text-xl font-black font-mono text-indigo-600">
                ${fmt(netoUsd)}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Wallet size={20} />
            </div>
          </div>
        </div>
      )}

      {/* TABS DE VISUALIZACIÓN */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTabVista('neto')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            tabVista === 'neto'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Neto Consolidado por Forma de Pago
        </button>
        <button
          type="button"
          onClick={() => setTabVista('detalle')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            tabVista === 'detalle'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Desglose Cobros y Vueltos
        </button>
        <button
          type="button"
          onClick={() => setTabVista('descuentos')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            tabVista === 'descuentos'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <span>🏷️ Descuentos Otorgados</span>
          {ventasConDescuento.length > 0 && (
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              tabVista === 'descuentos' ? 'bg-amber-800 text-white' : 'bg-amber-100 text-amber-800'
            }`}>
              {ventasConDescuento.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: NETO CONSOLIDADO */}
      {tabVista === 'neto' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-5">Forma de Pago</th>
                  <th className="py-3.5 px-5">Moneda</th>
                  <th className="py-3.5 px-5 text-right">Total Cobrado</th>
                  <th className="py-3.5 px-5 text-right">Total Vuelto</th>
                  <th className="py-3.5 px-5 text-right">Neto Moneda</th>
                  <th className="py-3.5 px-5 text-right">Neto USD</th>
                  <th className="py-3.5 px-5 text-right">Transacciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {netoPorForma
                  .filter((n) => Math.abs(n.totalCobrado) > 0.0001 || Math.abs(n.totalVuelto) > 0.0001 || Math.abs(n.montoNeto) > 0.0001)
                  .map((n, i) => (
                  <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5 font-bold text-slate-700">
                      {FORMA_LABEL[n.formaPago] || n.formaPago}
                    </td>
                    <td className="py-3.5 px-5 font-mono font-bold text-indigo-600">
                      {n.moneda}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-emerald-600 font-bold">
                      {fmt(n.totalCobrado)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-rose-500 font-bold">
                      {n.totalVuelto > 0 ? `-${fmt(n.totalVuelto)}` : '0.00'}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-black text-slate-800">
                      {fmt(n.montoNeto)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-black text-indigo-700">
                      ${fmt(n.montoNetoUSD)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-bold text-slate-600">
                      {n.lineas}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {netoPorForma.length === 0 && !cargando && (
            <div className="p-12 text-center text-slate-400 text-xs font-medium">
              Seleccione un rango de fechas o turno y presione Consultar para generar el cuadre.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DETALLE COBROS Y VUELTOS */}
      {tabVista === 'detalle' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-5">Tipo</th>
                  <th className="py-3.5 px-5">Forma de Pago</th>
                  <th className="py-3.5 px-5">Moneda</th>
                  <th className="py-3.5 px-5 text-right">Monto Moneda</th>
                  <th className="py-3.5 px-5 text-right">Monto USD</th>
                  <th className="py-3.5 px-5 text-right">Transacciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {resumen
                  .filter((r) => (parseFloat(r.TotalMontoMoneda) || 0) > 0.0001 || (parseFloat(r.TotalMontoUSD) || 0) > 0.0001)
                  .map((r, i) => {
                  const esV = r.EsVuelto === true || r.EsVuelto === 1;
                  return (
                    <tr
                      key={i}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        esV ? 'bg-rose-50/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                            esV ? 'badge-soft-danger' : 'badge-soft-success'
                          }`}
                        >
                          {esV ? 'Vuelto' : 'Cobro'}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 font-bold text-slate-700">
                        {FORMA_LABEL[r.FormaPago] || r.FormaPago}
                      </td>
                      <td className="py-3.5 px-5 font-mono font-bold text-indigo-600">
                        {r.Moneda}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold text-slate-700">
                        {fmt(r.TotalMontoMoneda)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-black text-slate-800">
                        ${fmt(r.TotalMontoUSD)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-bold text-slate-600">
                        {r.Lineas}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {resumen.length === 0 && !cargando && (
            <div className="p-12 text-center text-slate-400 text-xs font-medium">
              Seleccione un rango de fechas o turno y presione Consultar para generar el cuadre.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DESCUENTOS OTORGADOS */}
      {tabVista === 'descuentos' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 bg-amber-50/50 border-b border-amber-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-amber-800 font-extrabold text-xs uppercase tracking-wider flex items-center gap-1.5">
                🏷️ Detalle de Descuentos Autorizados en el Turno / Periodo
              </span>
            </div>
            {totalesVenta?.totalDescuentosUSD > 0 && (
              <span className="text-xs font-mono font-black text-rose-600 bg-white px-3 py-1 rounded-lg border border-amber-200 shadow-2xs">
                Total Descontado: -${fmt(totalesVenta.totalDescuentosUSD)} USD
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-5">Factura</th>
                  <th className="py-3.5 px-5 text-right">Subtotal Bruto (USD)</th>
                  <th className="py-3.5 px-5 text-right">Descuento Otorgado</th>
                  <th className="py-3.5 px-5 text-right">Total Cobrado (USD)</th>
                  <th className="py-3.5 px-5 text-center">Autorizado Por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {ventasConDescuento.map((v, i) => (
                  <tr key={i} className="hover:bg-amber-50/30 transition-colors">
                    <td className="py-3.5 px-5 font-mono font-bold text-indigo-600">
                      {v.numeroFactura}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-slate-600">
                      ${fmt(v.subtotalUSD)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-bold text-rose-600">
                      -${fmt(v.descuentoUSD)} ({Number(v.descuentoPorcentaje || 0).toFixed(0)}%)
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-black text-emerald-600">
                      ${fmt(v.totalUSD)}
                    </td>
                    <td className="py-3.5 px-5 text-center">
                      <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded-md font-bold text-[10px]">
                        {v.adminAutorizoUsuario || 'Admin'} {v.adminAutorizoNombre ? `(${v.adminAutorizoNombre})` : ''}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {ventasConDescuento.length === 0 && !cargando && (
            <div className="p-12 text-center text-slate-400 text-xs font-medium">
              No se registraron ventas con descuento en el rango de fechas o turno consultado.
            </div>
          )}
        </div>
      )}

      {/* COMPONENTE OCULTO DE IMPRESIÓN DE TICKET TÉRMICO DE ARQUEO */}
      <div style={{ display: 'none' }}>
        <div
          ref={ticketRef}
          style={{
            width: containerWidth,
            margin: '0 auto',
            fontFamily: 'monospace',
            color: '#000',
            padding: '1mm',
            boxSizing: 'border-box',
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
          {sesionInfo ? (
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
                  ACTA DE ARQUEO Y AUDITORÍA
                </h4>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>Turno ID: #{sesionInfo.Id}</p>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>Fecha: {new Date().toLocaleString()}</p>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>Cajero: {sesionInfo.Usuario}</p>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>
                  Auditor: {sesionInfo.AuditorUsuario || 'Supervisor'}
                </p>
                <p style={{ margin: '1px 0', fontSize: fontSub, fontWeight: 'bold' }}>
                  Estado: {estadoAuditoria}
                </p>
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

              {/* Valores declarados vs sistema */}
              <p style={{ margin: '2px 0', fontWeight: 'bold', fontSize: fontSub }}>
                DESGLOSE DE ARQUEO:
              </p>
              <table style={{ width: '100%', fontSize: fontTable, borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #000' }}>
                    <th style={{ textAlign: 'left', width: '45%' }}>Forma</th>
                    <th style={{ textAlign: 'right', width: '27%' }}>Decl.</th>
                    <th style={{ textAlign: 'right', width: '28%' }}>Dif.</th>
                  </tr>
                </thead>
                <tbody>
                  {sesionInfo.DetalleCierre
                    ?.filter((d: DetalleCierreItem) => d.montoDeclarado > 0 || d.montoSistema > 0)
                    .map((d: DetalleCierreItem, idx: number) => {
                      const nombre = (FORMA_LABEL[d.formaPago] || d.formaPago).replace(/ \(.+\)/, '');
                      return (
                        <tr key={idx}>
                          <td style={{ paddingTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {nombre}
                          </td>
                          <td style={{ textAlign: 'right', paddingTop: '2px', fontWeight: 'bold' }}>
                            {fmt(d.montoDeclarado)}
                          </td>
                          <td style={{ textAlign: 'right', paddingTop: '2px', fontSize: fontSub }}>
                            {Math.abs(d.diferencia) < 0.001
                              ? 'OK'
                              : d.diferencia > 0
                              ? `+${fmt(d.diferencia)}`
                              : fmt(d.diferencia)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

              {/* Totales */}
              <div style={{ fontSize: fontSizeBase, display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
                <span>TOTAL DECLARADO:</span>
                <span>${fmt(sesionInfo.MontoFinal)} USD</span>
              </div>
              <div style={{ fontSize: fontSizeBase, display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '2px' }}>
                <span>REAL RECIBIDO:</span>
                <span>${fmt(montoRecibidoFisico || sesionInfo.MontoFinal)} USD</span>
              </div>

              {/* Observaciones */}
              {observacionesSupervisor && (
                <>
                  <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>
                  <p style={{ margin: '2px 0', fontSize: fontSub, fontWeight: 'bold' }}>OBSERVACIONES:</p>
                  <p style={{ margin: '1px 0', fontSize: fontSub, whiteSpace: 'pre-wrap' }}>
                    {observacionesSupervisor}
                  </p>
                </>
              )}

              <div style={{ borderTop: '1px dashed #000', margin: '12px 0 4px 0' }}></div>

              {/* Firmas */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: es58 ? '14px' : '18px',
                  textAlign: 'center',
                  fontSize: fontSub,
                }}
              >
                <div style={{ flex: 1, paddingRight: '1mm' }}>
                  <p style={{ margin: 0 }}>_____________</p>
                  <p style={{ margin: '2px 0 0 0', fontWeight: 'bold' }}>Cajero</p>
                  <p style={{ margin: 0, fontSize: es58 ? '7px' : '8px', color: '#444' }}>(Entrega)</p>
                </div>
                <div style={{ flex: 1, paddingLeft: '1mm' }}>
                  <p style={{ margin: 0 }}>_____________</p>
                  <p style={{ margin: '2px 0 0 0', fontWeight: 'bold' }}>Supervisor</p>
                  <p style={{ margin: 0, fontSize: es58 ? '7px' : '8px', color: '#444' }}>(Recibe/Audita)</p>
                </div>
              </div>
            </div>
          ) : (
            <div>
              {/* Encabezado Período */}
              <div style={{ textAlign: 'center', marginBottom: es58 ? '4px' : '6px' }}>
                <h3 style={{ margin: '0 0 2px 0', fontSize: fontTitle, fontWeight: 'bold', textTransform: 'uppercase' }}>
                  {empresa?.Nombre || 'SISTEMA DE VENTAS'}
                </h3>
                {empresa?.Rif && (
                  <p style={{ margin: 0, fontSize: fontSub }}>RIF: {empresa.Rif}</p>
                )}
                <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>
                <h4 style={{ margin: '2px 0', fontSize: fontSizeBase, fontWeight: 'bold' }}>
                  CUADRE DE CAJA (CONSOLIDADO)
                </h4>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>Desde: {desde}  Hasta: {hasta}</p>
                <p style={{ margin: '1px 0', fontSize: fontSub }}>Impreso: {new Date().toLocaleString()}</p>
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

              <p style={{ margin: '2px 0', fontWeight: 'bold', fontSize: fontSub }}>
                NETO POR FORMA DE PAGO:
              </p>
              <table style={{ width: '100%', fontSize: fontTable, borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #000' }}>
                    <th style={{ textAlign: 'left', width: '50%' }}>Forma</th>
                    <th style={{ textAlign: 'right', width: '25%' }}>Moneda</th>
                    <th style={{ textAlign: 'right', width: '25%' }}>USD</th>
                  </tr>
                </thead>
                <tbody>
                  {netoPorForma
                    .filter((n) => Math.abs(n.montoNeto) > 0.0001)
                    .map((n, idx) => {
                      const nombre = (FORMA_LABEL[n.formaPago] || n.formaPago).replace(/ \(.+\)/, '');
                      return (
                        <tr key={idx}>
                          <td style={{ paddingTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {nombre}
                          </td>
                          <td style={{ textAlign: 'right', paddingTop: '2px' }}>
                            {fmt(n.montoNeto)} {n.moneda}
                          </td>
                          <td style={{ textAlign: 'right', paddingTop: '2px', fontWeight: 'bold' }}>
                            ${fmt(n.montoNetoUSD)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

              <div style={{ fontSize: fontSizeBase, display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
                <span>TOTAL FACTURAS:</span>
                <span>{totalesVenta?.totalFacturas || 0}</span>
              </div>
              <div style={{ fontSize: fontSizeBase, display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '2px' }}>
                <span>TOTAL COBRADO:</span>
                <span>${fmt(cobradoUsd)} USD</span>
              </div>
              <div style={{ fontSize: fontSizeBase, display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '2px' }}>
                <span>VUELTOS ENTREGADOS:</span>
                <span>${fmt(vueltoUsd)} USD</span>
              </div>
              <div style={{ fontSize: fontSizeBase, display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '2px' }}>
                <span>NETO EN CAJA:</span>
                <span>${fmt(netoUsd)} USD</span>
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '14px 0 4px 0' }}></div>

              <div style={{ textAlign: 'center', marginTop: '16px', fontSize: fontSub }}>
                <p style={{ margin: 0 }}>__________________________</p>
                <p style={{ margin: '2px 0 0 0', fontWeight: 'bold' }}>SUPERVISOR / AUDITOR</p>
                <p style={{ margin: 0, fontSize: es58 ? '7px' : '8px', color: '#444' }}>(Firma de Conformidad)</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
