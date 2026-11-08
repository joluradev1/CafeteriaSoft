import nodemailer from 'nodemailer';
import dns from 'dns';
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}
import { AppDataSource } from '../data-source';
import { logAuditoria } from '../audit/auditLogger';

export interface DatosCierreNotificacion {
  sesionId: number;
  cajero: string;
  nombreTienda: string;
  fechaApertura: string;
  fechaCierre: string;
  montoInicial: number;
  montoFinal: number;
  totalVentasUSD: number;
  totalFacturas: number;
  desglosePagos: Array<{
    formaPago: string;
    moneda: string;
    montoDeclarado: number;
    montoSistema: number;
    diferencia: number;
  }>;
  articulosAgotados: Array<{
    id: number;
    codigo: string;
    nombre: string;
    cantidadVendida: number;
    totalUSD: number;
    stockActual: number;
  }>;
  articulosVendidos: Array<{
    id: number;
    codigo: string;
    nombre: string;
    cantidadVendida: number;
    totalUSD: number;
    stockActual: number;
  }>;
  totalVentasBrutasUSD?: number;
  totalDescuentosUSD?: number;
  facturasConDescuento?: number;
  ventasConDescuento?: Array<{
    numeroFactura: string;
    subtotalUSD: number;
    descuentoUSD: number;
    descuentoPorcentaje: number;
    totalUSD: number;
    adminAutorizo?: string;
  }>;
}

const FORMA_LABEL: Record<string, string> = {
  EFECTIVO_BS: 'Efectivo Bs',
  EFECTIVO_USD: 'Efectivo USD',
  EFECTIVO_COP: 'Efectivo COP',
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

export class NotificacionService {
  /**
   * Obtiene la configuración de notificaciones desde ConfiguracionSistema
   */
  static async getConfiguracion(): Promise<Record<string, string>> {
    const rows = await AppDataSource.query(`
      SELECT Clave, Valor FROM ConfiguracionSistema 
      WHERE Clave IN (
        'NOTIFICACIONES_CIERRE_ACTIVO',
        'GERENTE_EMAIL',
        'GERENTE_WHATSAPP',
        'SMTP_HOST',
        'SMTP_PORT',
        'SMTP_USER',
        'SMTP_PASS',
        'SMTP_SECURE',
        'SMTP_FROM_NAME',
        'WHATSAPP_API_URL',
        'WHATSAPP_API_TOKEN',
        'NOMBRE_TIENDA',
        'RIF_TIENDA'
      )
    `);
    const map: Record<string, string> = {};
    for (const r of rows || []) map[r.Clave] = r.Valor || '';
    return map;
  }

  /**
   * Recopila todos los datos estadísticos, financieros y de inventario de una sesión de caja
   */
  static async recopilarDatosCierre(sesionCajaId: number): Promise<DatosCierreNotificacion | null> {
    try {
      // 1. Datos de la sesión
      const sesionRows = await AppDataSource.query(`
        SELECT s.*, u.Usuario
        FROM SesionesCaja s
        LEFT JOIN Usuarios u ON u.Id = s.UsuarioId
        WHERE s.Id = @0
      `, [sesionCajaId]);

      if (!sesionRows || sesionRows.length === 0) return null;
      const sesion = sesionRows[0];

      // 2. Nombre de tienda
      const config = await this.getConfiguracion();
      const nombreTienda = config['NOMBRE_TIENDA'] || 'VENTASSOFT';

      // 3. Totales de ventas y descuentos de la sesión
      const ventasResumen = await AppDataSource.query(`
        SELECT 
          COUNT(v.Id) AS TotalFacturas,
          ISNULL(SUM(ISNULL(v.SubTotal, ISNULL(v.TotalUSD, v.Total))), 0) AS TotalVentasBrutasUSD,
          ISNULL(SUM(ISNULL(v.TotalUSD, v.Total)), 0) AS TotalVentasUSD,
          ISNULL(SUM(ISNULL(v.DescuentoUSD, 0)), 0) AS TotalDescuentosUSD,
          SUM(CASE WHEN ISNULL(v.DescuentoUSD, 0) > 0 THEN 1 ELSE 0 END) AS FacturasConDescuento
        FROM Ventas v
        WHERE v.SesionCajaId = @0 
          AND (v.Estado = 1 OR v.Estado IS NULL) 
          AND v.NumeroFactura NOT LIKE 'ANULADA-%'
      `, [sesionCajaId]);

      const totalFacturas = Number(ventasResumen[0]?.TotalFacturas || 0);
      const totalVentasBrutasUSD = Number(ventasResumen[0]?.TotalVentasBrutasUSD || 0);
      const totalVentasUSD = Number(ventasResumen[0]?.TotalVentasUSD || 0);
      const totalDescuentosUSD = Number(ventasResumen[0]?.TotalDescuentosUSD || 0);
      const facturasConDescuento = Number(ventasResumen[0]?.FacturasConDescuento || 0);

      // 3.1 Lista de ventas con descuento otorgado
      const ventasDescRows = await AppDataSource.query(`
        SELECT 
          v.NumeroFactura,
          ISNULL(v.SubTotal, ISNULL(v.TotalUSD, v.Total)) AS SubTotalUSD,
          ISNULL(v.DescuentoUSD, 0) AS DescuentoUSD,
          ISNULL(v.DescuentoPorcentaje, 0) AS DescuentoPorcentaje,
          ISNULL(v.TotalUSD, v.Total) AS TotalUSD,
          uAdmin.Usuario AS AdminAutorizo
        FROM Ventas v
        LEFT JOIN Usuarios uAdmin ON uAdmin.Id = v.AdminAutorizoId
        WHERE v.SesionCajaId = @0
          AND (v.Estado = 1 OR v.Estado IS NULL)
          AND v.NumeroFactura NOT LIKE 'ANULADA-%'
          AND ISNULL(v.DescuentoUSD, 0) > 0
        ORDER BY v.Id DESC
      `, [sesionCajaId]);

      const ventasConDescuento = (ventasDescRows || []).map((v: any) => ({
        numeroFactura: v.NumeroFactura || '',
        subtotalUSD: Number(v.SubTotalUSD || 0),
        descuentoUSD: Number(v.DescuentoUSD || 0),
        descuentoPorcentaje: Number(v.DescuentoPorcentaje || 0),
        totalUSD: Number(v.TotalUSD || 0),
        adminAutorizo: v.AdminAutorizo || 'Admin',
      }));

      // 4. Desglose de formas de pago
      let desglosePagos: any[] = [];
      if (sesion.DetalleCierre) {
        try {
          const raw = typeof sesion.DetalleCierre === 'string' ? JSON.parse(sesion.DetalleCierre) : sesion.DetalleCierre;
          if (Array.isArray(raw)) desglosePagos = raw;
        } catch {}
      }

      // Si no hubo desglose declarado en la sesión, consultar directamente de VentasPagos
      if (desglosePagos.length === 0) {
        const pagosRows = await AppDataSource.query(`
          SELECT 
            p.FormaPago,
            p.Moneda,
            SUM(CASE WHEN p.EsVuelto = 1 THEN -p.Monto ELSE p.Monto END) AS MontoNeto
          FROM VentasPagos p
          INNER JOIN Ventas v ON v.Id = p.VentaId
          WHERE v.SesionCajaId = @0 
            AND (v.Estado = 1 OR v.Estado IS NULL) 
            AND v.NumeroFactura NOT LIKE 'ANULADA-%'
          GROUP BY p.FormaPago, p.Moneda
        `, [sesionCajaId]);

        desglosePagos = (pagosRows || []).map((p: any) => ({
          formaPago: p.FormaPago,
          moneda: p.Moneda,
          montoDeclarado: Number(p.MontoNeto || 0),
          montoSistema: Number(p.MontoNeto || 0),
          diferencia: 0,
        }));
      }

      // 5. Artículos vendidos en la sesión y su existencia actual
      const articulosRows = await AppDataSource.query(`
        SELECT 
          A.Id,
          A.Codigo,
          A.Nombre,
          SUM(VD.Cantidad) AS CantidadVendida,
          SUM(CAST(VD.Cantidad AS DECIMAL(18,4)) * CAST(VD.PrecioUnitario AS DECIMAL(18,4))) AS TotalVentaUSD,
          ISNULL(stock.ExistenciaTotal, 0) AS StockActual
        FROM VentasDetalle VD
        INNER JOIN Ventas V ON VD.VentaId = V.Id
        INNER JOIN Articulos A ON VD.ArticuloId = A.Id
        LEFT JOIN (
          SELECT ArticuloId, SUM(Existencia) AS ExistenciaTotal 
          FROM Stock 
          GROUP BY ArticuloId
        ) stock ON stock.ArticuloId = A.Id
        WHERE V.SesionCajaId = @0 
          AND (V.Estado = 1 OR V.Estado IS NULL) 
          AND V.NumeroFactura NOT LIKE 'ANULADA-%'
        GROUP BY A.Id, A.Codigo, A.Nombre, stock.ExistenciaTotal
        ORDER BY StockActual ASC, CantidadVendida DESC
      `, [sesionCajaId]);

      const articulosVendidos = (articulosRows || []).map((a: any) => ({
        id: Number(a.Id),
        codigo: a.Codigo || 'S/C',
        nombre: a.Nombre,
        cantidadVendida: Number(a.CantidadVendida || 0),
        totalUSD: Number(a.TotalVentaUSD || 0),
        stockActual: Number(a.StockActual || 0),
      }));

      // Filtrar los que quedaron en stock cero o negativo para reposición
      const articulosAgotados = articulosVendidos.filter((a: any) => a.stockActual <= 0);

      return {
        sesionId: Number(sesion.Id),
        cajero: sesion.Usuario || 'Cajero',
        nombreTienda,
        fechaApertura: sesion.FechaApertura ? new Date(sesion.FechaApertura).toLocaleString() : 'N/A',
        fechaCierre: sesion.FechaCierre ? new Date(sesion.FechaCierre).toLocaleString() : new Date().toLocaleString(),
        montoInicial: Number(sesion.MontoInicial || 0),
        montoFinal: Number(sesion.MontoFinal || 0),
        totalVentasUSD,
        totalFacturas,
        totalVentasBrutasUSD,
        totalDescuentosUSD,
        facturasConDescuento,
        ventasConDescuento,
        desglosePagos,
        articulosAgotados,
        articulosVendidos,
      };
    } catch (e: any) {
      console.error('Error al recopilar datos de cierre:', e.message);
      return null;
    }
  }

  /**
   * Genera el texto plano formateado para WhatsApp con emojis y énfasis en stock cero
   */
  static formatearMensajeWhatsApp(d: DatosCierreNotificacion): string {
    const separador = '------------------------------------------';

    let txt = `📊 *REPORTE DE CIERRE DE CAJA — VENTAS DEL DÍA*\n`;
    txt += `🏪 *${d.nombreTienda.toUpperCase()}*\n`;
    txt += `👤 *Cajero:* ${d.cajero}\n`;
    txt += `🆔 *Turno / Sesión:* #${d.sesionId}\n`;
    txt += `📅 *Fecha:* ${d.fechaCierre}\n`;
    txt += `${separador}\n`;
    txt += `💰 *TOTAL VENTAS (NETO):* $${d.totalVentasUSD.toFixed(2)} USD\n`;
    if ((d.totalDescuentosUSD || 0) > 0) {
      txt += `🏷️ *Descuentos Otorgados:* -$${d.totalDescuentosUSD?.toFixed(2)} USD (${d.facturasConDescuento || 0} facturas)\n`;
      txt += `📈 *Total Ventas Brutas:* $${(d.totalVentasBrutasUSD || d.totalVentasUSD).toFixed(2)} USD\n`;
    }
    txt += `🧾 *Facturas emitidas:* ${d.totalFacturas}\n`;
    if (d.montoInicial > 0) txt += `💵 *Fondo Inicial:* $${d.montoInicial.toFixed(2)} USD\n`;
    txt += `📦 *Total Declarado:* $${d.montoFinal.toFixed(2)} USD\n`;
    txt += `${separador}\n`;

    if (d.ventasConDescuento && d.ventasConDescuento.length > 0) {
      txt += `🏷️ *DETALLE DE DESCUENTOS OTORGADOS:*\n`;
      d.ventasConDescuento.forEach((v) => {
        txt += `• Factura *${v.numeroFactura}*: -$${v.descuentoUSD.toFixed(2)} (${v.descuentoPorcentaje}%) - Total: $${v.totalUSD.toFixed(2)} [Aut: ${v.adminAutorizo || 'Admin'}]\n`;
      });
      txt += `${separador}\n`;
    }

    // Desglose de formas de pago
    txt += `📥 *MONTOS RECIBIDOS POR FORMA DE PAGO:*\n`;
    if (d.desglosePagos.length > 0) {
      d.desglosePagos.forEach((p) => {
        const label = FORMA_LABEL[p.formaPago] || p.formaPago;
        const monto = Number(p.montoDeclarado || p.montoSistema || 0);
        if (monto > 0) {
          txt += `• *${label} (${p.moneda}):* ${monto.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n`;
        }
      });
    } else {
      txt += `• Sin desglose reportado.\n`;
    }

    // ÉNFASIS EN ARTÍCULOS EN CERO PARA REPOSICIÓN
    txt += `${separador}\n`;
    if (d.articulosAgotados.length > 0) {
      txt += `🚨 *URGENTE: ARTÍCULOS AGOTADOS (STOCK EN CERO):*\n`;
      txt += `_Se requiere emitir orden de reposición de inmediato_\n`;
      d.articulosAgotados.forEach((a, idx) => {
        txt += `${idx + 1}. ⚠️ *${a.nombre}* [${a.codigo}]\n`;
        txt += `   └ Vendidos hoy: *${a.cantidadVendida}* | Quedan: *${a.stockActual}*\n`;
      });
    } else {
      txt += `✅ *STOCK EN REGLA:* Ningún artículo vendido quedó en cero.\n`;
    }

    // Resumen de todos los artículos vendidos
    txt += `${separador}\n`;
    txt += `📋 *PRODUCTOS VENDIDOS EN EL TURNO (${d.articulosVendidos.length}):*\n`;
    d.articulosVendidos.slice(0, 30).forEach((a) => {
      txt += `• ${a.nombre} x${a.cantidadVendida} (Stock act: ${a.stockActual})\n`;
    });
    if (d.articulosVendidos.length > 30) {
      txt += `• ... y ${d.articulosVendidos.length - 30} producto(s) más.\n`;
    }

    txt += `${separador}\n`;
    txt += `_Mensaje generado automáticamente por VentasSoft_`;

    return txt;
  }

  /**
   * Genera el HTML enriquecido para el correo electrónico
   */
  static formatearHtmlEmail(d: DatosCierreNotificacion): string {
    const filasPagos = d.desglosePagos
      .filter((p) => Number(p.montoDeclarado || p.montoSistema || 0) > 0)
      .map((p) => {
        const label = FORMA_LABEL[p.formaPago] || p.formaPago;
        const monto = Number(p.montoDeclarado || p.montoSistema || 0);
        return `
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #1e293b;">${label}</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; text-align: center; font-family: monospace; font-weight: bold; color: #4f46e5;">${p.moneda}</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; text-align: right; font-family: monospace; font-weight: 800; color: #0f172a;">${monto.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        `;
      }).join('');

    const filasAgotados = d.articulosAgotados.map((a) => `
      <tr style="background-color: #fff1f2;">
        <td style="padding: 10px 14px; border-bottom: 1px solid #fecdd3; font-family: monospace; font-weight: bold; color: #9f1239;">${a.codigo}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #fecdd3; font-weight: 700; color: #881337;">${a.nombre}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #fecdd3; text-align: center; font-weight: 800; color: #be123c;">${a.cantidadVendida}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #fecdd3; text-align: center; font-weight: 900; color: #e11d48; background-color: #ffe4e6;">${a.stockActual} (AGOTADO)</td>
      </tr>
    `).join('');

    const filasVendidos = d.articulosVendidos.map((a) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9; font-family: monospace; color: #64748b; font-size: 12px;">${a.codigo}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9; font-weight: 600; color: #334155;">${a.nombre}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9; text-align: center; font-weight: 700; color: #0f172a;">${a.cantidadVendida}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9; text-align: right; font-family: monospace; font-weight: 700; color: #059669;">$${a.totalUSD.toFixed(2)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9; text-align: center; font-weight: 800; color: ${a.stockActual <= 0 ? '#e11d48' : '#0f172a'};">${a.stockActual}</td>
      </tr>
    `).join('');

    const tieneDescuentos = (d.totalDescuentosUSD || 0) > 0;
    const filasDescuentos = (d.ventasConDescuento || []).map((v) => `
      <tr style="background-color: #fffbeb;">
        <td style="padding: 8px 12px; border-bottom: 1px solid #fef3c7; font-family: monospace; font-weight: bold; color: #92400e;">${v.numeroFactura}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #fef3c7; text-align: right; font-family: monospace; color: #64748b;">$${v.subtotalUSD.toFixed(2)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #fef3c7; text-align: right; font-family: monospace; font-weight: 800; color: #dc2626;">-$${v.descuentoUSD.toFixed(2)} (${v.descuentoPorcentaje}%)</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #fef3c7; text-align: right; font-family: monospace; font-weight: 800; color: #059669;">$${v.totalUSD.toFixed(2)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #fef3c7; text-align: center; font-weight: 700; color: #b45309;">${v.adminAutorizo || 'Admin'}</td>
      </tr>
    `).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Reporte de Cierre de Caja</title>
      </head>
      <body style="margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #0f172a;">
        <div style="max-width: 680px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
          
          <!-- Encabezado -->
          <div style="background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); padding: 24px; color: #ffffff; text-align: center;">
            <h1 style="margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">${d.nombreTienda.toUpperCase()}</h1>
            <p style="margin: 4px 0 0 0; font-size: 14px; opacity: 0.9;">Reporte Oficial de Cierre de Caja y Arqueo</p>
            <div style="margin-top: 12px; display: inline-block; background-color: rgba(255,255,255,0.15); padding: 4px 12px; border-radius: 8px; font-size: 12px; font-weight: 700;">
              Turno #${d.sesionId} &bull; Cajero: ${d.cajero}
            </div>
          </div>

          <div style="padding: 24px;">
            <!-- Fechas -->
            <p style="margin: 0 0 16px 0; font-size: 12px; color: #64748b; text-align: center;">
              Apertura: <b>${d.fechaApertura}</b> &bull; Cierre: <b>${d.fechaCierre}</b>
            </p>

            <!-- Cards de Métricas Principales -->
            <table style="width: 100%; border-collapse: separate; border-spacing: 8px; margin-bottom: 20px;">
              <tr>
                <td style="width: ${tieneDescuentos ? '25%' : '33%'}; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 12px 10px; text-align: center;">
                  <span style="display: block; font-size: 10px; font-weight: 700; color: #047857; text-transform: uppercase;">Total Ventas (Neto)</span>
                  <span style="font-size: 20px; font-weight: 900; font-family: monospace; color: #065f46;">$${d.totalVentasUSD.toFixed(2)}</span>
                </td>
                ${tieneDescuentos ? `
                <td style="width: 25%; background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 12px 10px; text-align: center;">
                  <span style="display: block; font-size: 10px; font-weight: 700; color: #b45309; text-transform: uppercase;">Descuentos (-$)</span>
                  <span style="font-size: 20px; font-weight: 900; font-family: monospace; color: #dc2626;">-$${d.totalDescuentosUSD?.toFixed(2)}</span>
                  <span style="display: block; font-size: 10px; color: #92400e; margin-top: 2px;">${d.facturasConDescuento || 0} facturas</span>
                </td>
                ` : ''}
                <td style="width: ${tieneDescuentos ? '25%' : '33%'}; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 10px; text-align: center;">
                  <span style="display: block; font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Total Facturas</span>
                  <span style="font-size: 20px; font-weight: 900; font-family: monospace; color: #1e293b;">${d.totalFacturas}</span>
                </td>
                <td style="width: ${tieneDescuentos ? '25%' : '33%'}; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px 10px; text-align: center;">
                  <span style="display: block; font-size: 10px; font-weight: 700; color: #1d4ed8; text-transform: uppercase;">Total Declarado</span>
                  <span style="font-size: 20px; font-weight: 900; font-family: monospace; color: #1e40af;">$${d.montoFinal.toFixed(2)}</span>
                </td>
              </tr>
            </table>

            <!-- SECCIÓN: DESCUENTOS OTORGADOS (Si los hubo) -->
            ${tieneDescuentos && (d.ventasConDescuento || []).length > 0 ? `
            <div style="margin-bottom: 24px;">
              <h3 style="margin: 0 0 10px 0; font-size: 14px; font-weight: 800; color: #b45309; text-transform: uppercase; letter-spacing: 0.5px;">
                🏷️ Descuentos Especiales Otorgados (${d.ventasConDescuento?.length})
              </h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #fde68a; border-radius: 10px; overflow: hidden;">
                <thead>
                  <tr style="background-color: #fef3c7; text-align: left; font-size: 11px; text-transform: uppercase; color: #92400e;">
                    <th style="padding: 8px 12px;">Factura</th>
                    <th style="padding: 8px 12px; text-align: right;">Subtotal</th>
                    <th style="padding: 8px 12px; text-align: right;">Descuento Otorgado</th>
                    <th style="padding: 8px 12px; text-align: right;">Total Neto</th>
                    <th style="padding: 8px 12px; text-align: center;">Autorizado Por</th>
                  </tr>
                </thead>
                <tbody>
                  ${filasDescuentos}
                </tbody>
              </table>
            </div>
            ` : ''}

            <!-- Tabla Formas de Pago -->
            <div style="margin-bottom: 24px;">
              <h3 style="margin: 0 0 10px 0; font-size: 14px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.5px;">
                💵 Montos Recibidos por Forma de Pago
              </h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
                <thead>
                  <tr style="background-color: #f1f5f9; text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b;">
                    <th style="padding: 10px 14px;">Forma de Pago</th>
                    <th style="padding: 10px 14px; text-align: center;">Moneda</th>
                    <th style="padding: 10px 14px; text-align: right;">Monto Recibido</th>
                  </tr>
                </thead>
                <tbody>
                  ${filasPagos || '<tr><td colspan="3" style="padding: 12px; text-align: center; color: #94a3b8;">Sin movimientos</td></tr>'}
                </tbody>
              </table>
            </div>

            <!-- SECCIÓN DE ALERTA: ARTÍCULOS EN STOCK CERO (REPOSICIÓN) -->
            <div style="margin-bottom: 24px;">
              ${d.articulosAgotados.length > 0 ? `
                <div style="background-color: #fff1f2; border: 2px solid #f43f5e; border-radius: 12px; padding: 16px; margin-bottom: 12px;">
                  <h3 style="margin: 0 0 4px 0; font-size: 15px; font-weight: 900; color: #9f1239;">
                    🚨 ALERTA DE REPOSICIÓN: Artículos Agotados (${d.articulosAgotados.length})
                  </h3>
                  <p style="margin: 0 0 12px 0; font-size: 12px; color: #be123c;">
                    Los siguientes productos quedaron en existencia cero (0) tras las ventas de este turno. Se recomienda solicitar pedido de compra de inmediato:
                  </p>
                  <table style="width: 100%; border-collapse: collapse; font-size: 12px; background-color: #ffffff; border-radius: 8px; overflow: hidden;">
                    <thead>
                      <tr style="background-color: #ffe4e6; text-align: left; font-size: 11px; color: #9f1239;">
                        <th style="padding: 8px 12px;">Código</th>
                        <th style="padding: 8px 12px;">Producto</th>
                        <th style="padding: 8px 12px; text-align: center;">Vendidos</th>
                        <th style="padding: 8px 12px; text-align: center;">Stock Final</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filasAgotados}
                    </tbody>
                  </table>
                </div>
              ` : `
                <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 12px 16px; color: #166534; font-size: 12px; font-weight: 600;">
                  ✅ No hay artículos agotados en este turno. Todos los artículos vendidos conservan existencia positiva.
                </div>
              `}
            </div>

            <!-- Tabla de todos los artículos vendidos -->
            <div>
              <h3 style="margin: 0 0 10px 0; font-size: 14px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.5px;">
                📦 Detalle de Artículos Vendidos en el Turno (${d.articulosVendidos.length})
              </h3>
              <div style="border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
                <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                  <thead>
                    <tr style="background-color: #f8fafc; text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b;">
                      <th style="padding: 8px 12px;">Código</th>
                      <th style="padding: 8px 12px;">Producto</th>
                      <th style="padding: 8px 12px; text-align: center;">Cant.</th>
                      <th style="padding: 8px 12px; text-align: right;">Total USD</th>
                      <th style="padding: 8px 12px; text-align: center;">Stock Restante</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filasVendidos || '<tr><td colspan="5" style="padding: 12px; text-align: center; color: #94a3b8;">No se registraron artículos vendidos</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          <!-- Pie de correo -->
          <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 24px; text-align: center; font-size: 11px; color: #94a3b8;">
            Este reporte fue generado y transmitido automáticamente por el sistema <b>VentasSoft</b> al cerrar la caja.
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Envía el correo electrónico vía SMTP usando Nodemailer
   */
  static async enviarCorreo(d: DatosCierreNotificacion, config: Record<string, string>): Promise<{ exito: boolean; mensaje: string }> {
    const host = (config['SMTP_HOST'] || '').trim();
    const port = parseInt(config['SMTP_PORT'] || '587', 10);
    const user = (config['SMTP_USER'] || '').trim();
    const pass = (config['SMTP_PASS'] || '').replace(/\s+/g, '');
    const secure = config['SMTP_SECURE'] === '1' || port === 465;
    const fromName = (config['SMTP_FROM_NAME'] || 'VentasSoft - Notificaciones').trim();
    const destinatario = (config['GERENTE_EMAIL'] || '').trim();

    if (!host || !user || !destinatario) {
      return { exito: false, mensaje: 'Configuración SMTP incompleta o falta el correo de la gerente.' };
    }

    try {
      // Resolver explícitamente a IPv4 usando dns.promises.lookup nativo del sistema operativo.
      // Esto previene que Nodemailer intente conectarse a direcciones IPv6 (ENETUNREACH).
      let targetHost = host;
      try {
        const lookupRes = await dns.promises.lookup(host, { family: 4 });
        if (lookupRes && lookupRes.address) {
          targetHost = lookupRes.address;
        }
      } catch (dnsErr) {
        console.warn('No se pudo resolver IPv4 previamente con dns.lookup:', dnsErr);
      }

      const transporter = nodemailer.createTransport({
        host: targetHost,
        port,
        secure,
        auth: {
          user,
          pass,
        },
        tls: {
          servername: host, // Garantiza que el certificado TLS de Google coincida con smtp.gmail.com
          rejectUnauthorized: false,
        },
      } as any);

      const subject = `[Cierre de Caja] Turno #${d.sesionId} - ${d.nombreTienda} - Total: $${d.totalVentasUSD.toFixed(2)} USD${d.articulosAgotados.length > 0 ? ` (⚠️ ${d.articulosAgotados.length} Agotados)` : ''}`;
      const html = this.formatearHtmlEmail(d);

      await transporter.sendMail({
        from: `"${fromName}" <${user}>`,
        to: destinatario,
        subject,
        html,
      });

      console.log(`✅ Correo de cierre de caja enviado con éxito a ${destinatario}`);
      return { exito: true, mensaje: `Correo enviado exitosamente a ${destinatario}` };
    } catch (error: any) {
      console.error('❌ Error al enviar correo de cierre:', error.message);
      return { exito: false, mensaje: error.message };
    }
  }

  /**
   * Envía el mensaje de WhatsApp a través del endpoint API configurado (100% en segundo plano)
   */
  static async enviarWhatsApp(d: DatosCierreNotificacion, config: Record<string, string>): Promise<{ exito: boolean; mensaje: string }> {
    const apiUrl = config['WHATSAPP_API_URL'];
    const apiToken = config['WHATSAPP_API_TOKEN'];
    const telefono = (config['GERENTE_WHATSAPP'] || '').replace(/[^0-9]/g, '');

    if (!apiUrl || !telefono) {
      return { exito: false, mensaje: 'Falta configurar la URL de la API de WhatsApp o el teléfono de la gerente.' };
    }

    const mensajeTexto = this.formatearMensajeWhatsApp(d);

    try {
      // Soportar los formatos estándar de APIs de WhatsApp (UltraMsg, Whapi, Baileys, Custom Webhooks)
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiToken) {
        headers['Authorization'] = `Bearer ${apiToken}`;
      }

      const bodyPayload = {
        token: apiToken || undefined,
        to: telefono,
        phone: telefono,
        chatId: `${telefono}@c.us`,
        body: mensajeTexto,
        message: mensajeTexto,
        text: mensajeTexto,
      };

      const res = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error(`❌ Error en respuesta de API WhatsApp (${res.status}):`, errText);
        return { exito: false, mensaje: `API WhatsApp respondió con error ${res.status}: ${errText.slice(0, 150)}` };
      }

      console.log(`✅ Mensaje de WhatsApp enviado con éxito a ${telefono}`);
      return { exito: true, mensaje: `WhatsApp enviado exitosamente a +${telefono}` };
    } catch (error: any) {
      console.error('❌ Error al enviar WhatsApp en segundo plano:', error.message);
      return { exito: false, mensaje: error.message };
    }
  }

  /**
   * Método orquestador: Ejecuta el envío de correo y WhatsApp al cerrar la caja
   */
  static async procesarNotificacionesCierre(sesionCajaId: number, req?: any): Promise<void> {
    try {
      const config = await this.getConfiguracion();
      const notifActivo = config['NOTIFICACIONES_CIERRE_ACTIVO'] !== '0';
      const tieneEmail = Boolean(config['GERENTE_EMAIL'] && config['GERENTE_EMAIL'].trim());
      const tieneWA = Boolean(config['GERENTE_WHATSAPP'] && config['WHATSAPP_API_URL']);

      if (!notifActivo && !tieneEmail && !tieneWA) {
        console.log('ℹ️ Notificaciones de cierre desactivadas y sin destinatarios.');
        return;
      }

      const datos = await this.recopilarDatosCierre(sesionCajaId);
      if (!datos) {
        console.warn(`⚠️ No se pudieron obtener datos para la sesión #${sesionCajaId}`);
        return;
      }

      console.log(`🚀 Iniciando envío de notificaciones automáticas para sesión #${sesionCajaId}...`);

      // Enviar correo electrónico
      if (config['GERENTE_EMAIL']) {
        const resEmail = await this.enviarCorreo(datos, config);
        await logAuditoria({
          req,
          modulo: 'CAJAS',
          accion: 'NOTIFICACION_CORREO_CIERRE',
          entidad: 'SesionesCaja',
          entidadId: sesionCajaId,
          estado: resEmail.exito ? 'OK' : 'ERROR',
          httpStatus: resEmail.exito ? 200 : 500,
          errorMensaje: resEmail.exito ? null : resEmail.mensaje,
          payload: { destinatario: config['GERENTE_EMAIL'], agotados: datos.articulosAgotados.length },
        });
      }

      // Enviar WhatsApp en segundo plano
      if (config['GERENTE_WHATSAPP'] && config['WHATSAPP_API_URL']) {
        const resWA = await this.enviarWhatsApp(datos, config);
        await logAuditoria({
          req,
          modulo: 'CAJAS',
          accion: 'NOTIFICACION_WHATSAPP_CIERRE',
          entidad: 'SesionesCaja',
          entidadId: sesionCajaId,
          estado: resWA.exito ? 'OK' : 'ERROR',
          httpStatus: resWA.exito ? 200 : 500,
          errorMensaje: resWA.exito ? null : resWA.mensaje,
          payload: { telefono: config['GERENTE_WHATSAPP'], agotados: datos.articulosAgotados.length },
        });
      }
    } catch (e: any) {
      console.error('Error general al procesar notificaciones de cierre:', e.message);
    }
  }

  /**
   * Envía un correo de prueba con datos simulados para verificar las credenciales SMTP
   */
  static async probarCorreo(customConfig?: Record<string, string>): Promise<{ exito: boolean; mensaje: string }> {
    const config = { ...(await this.getConfiguracion()), ...(customConfig || {}) };
    const destinatario = config['GERENTE_EMAIL'];
    if (!destinatario) {
      return { exito: false, mensaje: 'Debe especificar el correo electrónico de la gerente.' };
    }

    const dummyDatos: DatosCierreNotificacion = {
      sesionId: 999,
      cajero: 'Cajero de Prueba',
      nombreTienda: config['NOMBRE_TIENDA'] || 'VENTASSOFT',
      fechaApertura: new Date().toLocaleString('es-VE'),
      fechaCierre: new Date().toLocaleString('es-VE'),
      montoInicial: 50.0,
      montoFinal: 350.0,
      totalVentasUSD: 300.0,
      totalFacturas: 5,
      desglosePagos: [
        { formaPago: 'EFECTIVO_USD', moneda: 'USD', montoDeclarado: 120.0, montoSistema: 120.0, diferencia: 0 },
        { formaPago: 'PAGO_MOVIL', moneda: 'VES', montoDeclarado: 4500.0, montoSistema: 4500.0, diferencia: 0 },
        { formaPago: 'TARJETA_DEBITO', moneda: 'VES', montoDeclarado: 2100.0, montoSistema: 2100.0, diferencia: 0 },
      ],
      articulosAgotados: [
        { id: 1, codigo: 'DEMO-001', nombre: 'Artículo de Muestra Agotado (Simulación)', cantidadVendida: 10, totalUSD: 50.0, stockActual: 0 },
      ],
      articulosVendidos: [
        { id: 1, codigo: 'DEMO-001', nombre: 'Artículo de Muestra Agotado (Simulación)', cantidadVendida: 10, totalUSD: 50.0, stockActual: 0 },
        { id: 2, codigo: 'DEMO-002', nombre: 'Artículo con Stock Disponible', cantidadVendida: 3, totalUSD: 30.0, stockActual: 15 },
      ],
    };

    return this.enviarCorreo(dummyDatos, config);
  }

  /**
   * Envía un WhatsApp de prueba con datos simulados para verificar la integración con la API
   */
  static async probarWhatsApp(customConfig?: Record<string, string>): Promise<{ exito: boolean; mensaje: string }> {
    const config = { ...(await this.getConfiguracion()), ...(customConfig || {}) };
    const dummyDatos: DatosCierreNotificacion = {
      sesionId: 999,
      cajero: 'Cajero de Prueba',
      nombreTienda: config['NOMBRE_TIENDA'] || 'VENTASSOFT',
      fechaApertura: new Date().toLocaleString('es-VE'),
      fechaCierre: new Date().toLocaleString('es-VE'),
      montoInicial: 50.0,
      montoFinal: 350.0,
      totalVentasUSD: 300.0,
      totalFacturas: 5,
      desglosePagos: [
        { formaPago: 'EFECTIVO_USD', moneda: 'USD', montoDeclarado: 120.0, montoSistema: 120.0, diferencia: 0 },
        { formaPago: 'PAGO_MOVIL', moneda: 'VES', montoDeclarado: 4500.0, montoSistema: 4500.0, diferencia: 0 },
      ],
      articulosAgotados: [
        { id: 1, codigo: 'DEMO-001', nombre: 'Artículo Agotado (Simulación)', cantidadVendida: 10, totalUSD: 50.0, stockActual: 0 },
      ],
      articulosVendidos: [
        { id: 1, codigo: 'DEMO-001', nombre: 'Artículo Agotado (Simulación)', cantidadVendida: 10, totalUSD: 50.0, stockActual: 0 },
        { id: 2, codigo: 'DEMO-002', nombre: 'Artículo Disponible', cantidadVendida: 3, totalUSD: 30.0, stockActual: 15 },
      ],
    };

    return this.enviarWhatsApp(dummyDatos, config);
  }
}
