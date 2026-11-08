import React from 'react';
import { useEmpresa } from '../context/EmpresaContext';

export type FormatoTicket = '80mm' | '58mm';

interface TicketProps {
  venta: {
    numeroFactura: string;
    items: any[];
    total: number;
    totalUSD?: number;
    subtotalUSD?: number;
    descuentoUSD?: number;
    descuentoPorcentaje?: number;
    fecha: string;
    tasas?: { COP: number; VES: number; BRL: number };
    pagos?: { formaPago: string; moneda: string; monto: number; esVuelto?: boolean }[];
    vueltoUSD?: number;
    cobrosUSD?: number;
    monedasActivas?: string[];
    monedaDefecto?: string;
    monedaTicket?: string;
    clienteNombre?: string;
    clienteCedula?: string;
    clienteDireccion?: string;
    clienteTelefono?: string;
    esReimpresion?: boolean;
    esAnulada?: boolean;
    formato?: FormatoTicket;
  };
  formatoOverride?: FormatoTicket;
}

const FORMA_LABEL: Record<string, string> = {
  EFECTIVO_BS: 'Efectivo Bs',
  EFECTIVO_USD: 'Efectivo USD',
  EFECTIVO_COP: 'Efectivo COP',
  TARJETA_DEBITO: 'T. débito',
  TARJETA_CREDITO: 'T. crédito',
  PAGO_MOVIL: 'Pago móvil',
  TRANSFERENCIA: 'Transferencia',
  PIX: 'PIX',
  NEKI: 'Nequi',
  BIOPAGO: 'Biopago',
  ZELLE: 'Zelle',
  BINANCE: 'Binance',
  CASHEA: 'Cashea',
};

export const TicketVenta = React.forwardRef<HTMLDivElement, TicketProps>(({ venta, formatoOverride }, ref) => {
  const { empresa } = useEmpresa();
  const formato: FormatoTicket = formatoOverride || venta.formato || '80mm';
  const es58 = formato === '58mm';

  // Determinar la moneda en que se emitirá e imprimirá el ticket
  const monedaImpresion: 'USD' | 'COP' | 'VES' | 'BRL' = (() => {
    const raw = String(venta.monedaTicket || '').toUpperCase();
    if (['USD', 'COP', 'VES', 'BRL'].includes(raw)) return raw as any;
    const def = String(venta.monedaDefecto || '').toUpperCase();
    if (['USD', 'COP', 'VES', 'BRL'].includes(def)) return def as any;
    return 'USD';
  })();

  const totalUsd = Number(venta.totalUSD ?? venta.total ?? 0);
  const tasas = venta.tasas || { COP: 4000, VES: 820, BRL: 5.5 };
  const tasaVES = Number(tasas.VES) || 1;
  const tasaCOP = Number(tasas.COP) || 4000;
  const tasaBRL = Number(tasas.BRL) || 5.5;

  // Factor de conversión desde USD hacia la moneda de impresión
  const factorConversion = (() => {
    switch (monedaImpresion) {
      case 'COP': return tasaCOP;
      case 'VES': return tasaVES;
      case 'BRL': return tasaBRL;
      case 'USD':
      default:
        return 1;
    }
  })();

  const simboloMoneda = (() => {
    switch (monedaImpresion) {
      case 'COP': return 'COP $';
      case 'VES': return 'Bs.';
      case 'BRL': return 'R$';
      case 'USD':
      default:
        return '$';
    }
  })();

  const labelColumna = (() => {
    switch (monedaImpresion) {
      case 'COP': return 'COP $';
      case 'VES': return 'BS.';
      case 'BRL': return 'R$';
      case 'USD':
      default:
        return 'USD $';
    }
  })();

  const formatearMonto = (montoEnMoneda: number) => {
    const decimals = monedaImpresion === 'COP' ? 0 : 2;
    const locale = monedaImpresion === 'COP' ? 'es-CO' : (monedaImpresion === 'VES' ? 'es-VE' : 'en-US');
    return montoEnMoneda.toLocaleString(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  };

  const totalImpresion = totalUsd * factorConversion;

  const pagosRecibidos = (venta.pagos || []).filter((p) => !p.esVuelto);
  const pagosVueltos = (venta.pagos || []).filter((p) => p.esVuelto);

  // Vuelto total en USD
  const vueltoUsd = Number(venta.vueltoUSD ?? pagosVueltos.reduce((acc, p) => {
    const m = Number(p.monto) || 0;
    if (p.moneda === 'USD') return acc + m;
    if (p.moneda === 'VES' && tasaVES > 0) return acc + m / tasaVES;
    if (p.moneda === 'COP' && tasaCOP > 0) return acc + m / tasaCOP;
    if (p.moneda === 'BRL' && tasaBRL > 0) return acc + m / tasaBRL;
    return acc;
  }, 0));

  const containerWidth = es58 ? '45mm' : '65mm';
  const fontSizeBase = es58 ? '8.5px' : '10.5px';
  const fontTitle = es58 ? '11.5px' : '14px';
  const fontTable = es58 ? '8px' : '10px';
  const fontTotal = es58 ? '11px' : '13px';
  const fontSmall = es58 ? '7px' : '8.5px';

  return (
    <div
      ref={ref}
      style={{
        width: containerWidth,
        maxWidth: containerWidth,
        fontFamily: "'Courier New', Courier, monospace",
        fontSize: fontSizeBase,
        lineHeight: es58 ? 1.15 : 1.22,
        padding: es58 ? '2mm 1.5mm' : '3mm 2mm',
        backgroundColor: 'white',
        color: '#000',
        boxSizing: 'border-box',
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

      {/* CABECERA / DATOS DE LA EMPRESA */}
      <div style={{ textAlign: 'center', marginBottom: es58 ? '5px' : '8px' }}>
        <strong style={{ fontSize: fontTitle, textTransform: 'uppercase' }}>
          {empresa.nombreTienda || 'SISTEMA DE VENTAS'}
        </strong>
        {empresa.rifTienda && (
          <div><small style={{ fontSize: fontSmall }}>RIF/NIT: {empresa.rifTienda}</small></div>
        )}
        {empresa.sloganTienda && (
          <div><small style={{ fontSize: fontSmall }}>{empresa.sloganTienda}</small></div>
        )}
        {empresa.direccionTienda && (
          <div><small style={{ fontSize: fontSmall }}>{empresa.direccionTienda}</small></div>
        )}
        {empresa.telefonoTienda && (
          <div><small style={{ fontSize: fontSmall }}>Telf: {empresa.telefonoTienda}</small></div>
        )}
        {venta.esAnulada && (
          <div style={{ margin: '3px 0 2px', padding: '2px 4px', border: '2px solid black', fontSize: fontTable, fontWeight: 'bold' }}>
            *** FACTURA ANULADA ***
          </div>
        )}
        {venta.esReimpresion && (
          <div style={{ margin: '3px 0 2px', padding: '2px 4px', border: '1px dashed black', fontSize: fontSmall, fontWeight: 'bold' }}>
            *** REIMPRESIÓN / DUPLICADO ***
          </div>
        )}
      </div>

      {/* DATOS DE LA FACTURA */}
      <div style={{ marginBottom: es58 ? '3px' : '5px' }}>
        <strong>Comprobante:</strong> {venta.numeroFactura}
        <br />
        <strong>Fecha:</strong> {new Date(venta.fecha).toLocaleString()}
      </div>

      {/* DATOS DEL CLIENTE */}
      <div style={{ borderTop: '1px dashed black', paddingTop: es58 ? '3px' : '5px', marginBottom: es58 ? '3px' : '5px' }}>
        <div>
          <strong>CLIENTE:</strong> {(venta.clienteNombre || 'CLIENTE DE CONTADO').toUpperCase()}
        </div>
        {venta.clienteCedula && (
          <div>
            <strong>DOC/ID:</strong> {venta.clienteCedula}
          </div>
        )}
        {venta.clienteDireccion && (
          <div>
            <strong>DIR:</strong> {venta.clienteDireccion}
          </div>
        )}
        {venta.clienteTelefono && (
          <div>
            <strong>TEL:</strong> {venta.clienteTelefono}
          </div>
        )}
      </div>

      <div style={{ borderBottom: '1px dashed black', marginBottom: es58 ? '3px' : '5px' }}></div>

      {/* TABLA DE ARTÍCULOS */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: fontTable, tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: es58 ? '60%' : '63%' }} />
          <col style={{ width: es58 ? '40%' : '37%' }} />
        </colgroup>
        <thead>
          <tr style={{ borderBottom: '1px solid #000' }}>
            <th style={{ textAlign: 'left', paddingBottom: '2px', overflow: 'hidden' }}>ARTÍCULO</th>
            <th style={{ textAlign: 'right', paddingBottom: '2px', paddingRight: '1mm', whiteSpace: 'nowrap' }}>{labelColumna}</th>
          </tr>
        </thead>
        <tbody>
          {venta.items.map((item, i) => {
            const cant = Number(item.cantidad || item.Cantidad || 1);
            const subUsd = Number(item.subtotal || item.Subtotal || 0);
            const precioIndivUsd = cant > 0 ? subUsd / cant : subUsd;
            const itemNombre = (item.Nombre || item.ArticuloNombre || item.Producto || 'PRODUCTO').toUpperCase();

            const precioIndivImp = precioIndivUsd * factorConversion;
            const subImp = subUsd * factorConversion;

            return (
              <tr key={i} style={{ borderBottom: '1px dotted #e5e5e5' }}>
                <td style={{ paddingTop: es58 ? '2px' : '3px', paddingBottom: es58 ? '2px' : '3px', wordBreak: 'break-word', paddingRight: '2px' }}>
                  {itemNombre}
                  <br />
                  <small style={{ fontSize: fontSmall }}>
                    {cant} x {simboloMoneda} {formatearMonto(precioIndivImp)}
                  </small>
                </td>
                <td style={{ textAlign: 'right', verticalAlign: 'bottom', whiteSpace: 'nowrap', paddingTop: es58 ? '2px' : '3px', paddingRight: '1mm' }}>
                  {formatearMonto(subImp)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* SUBTOTAL Y DESCUENTO SI APLICA */}
      {Boolean(venta.descuentoUSD && venta.descuentoUSD > 0) && (
        <div style={{ borderTop: '1px dashed black', marginTop: es58 ? '4px' : '5px', paddingTop: '3px', paddingRight: '1mm', textAlign: 'right', fontSize: fontTable }}>
          <div>
            SUBTOTAL: {simboloMoneda} {formatearMonto((venta.subtotalUSD || (totalUsd + Number(venta.descuentoUSD))) * factorConversion)}
          </div>
          <div style={{ fontWeight: 'bold' }}>
            DESCUENTO ({Number(venta.descuentoPorcentaje || 0).toFixed(0)}%): -{simboloMoneda} {formatearMonto(Number(venta.descuentoUSD) * factorConversion)}
          </div>
        </div>
      )}

      {/* TOTAL FACTURA EN LA MONEDA SELECCIONADA */}
      <div style={{ borderTop: '1px dashed black', marginTop: es58 ? '4px' : '5px', paddingTop: '3px', paddingRight: '1mm', textAlign: 'right', fontSize: fontTotal, fontWeight: 'bold' }}>
        TOTAL: {simboloMoneda} {formatearMonto(totalImpresion)}
      </div>

      {/* REFERENCIA EN OTRAS MONEDAS ACTIVAS */}
      {monedaImpresion !== 'USD' && (
        <div style={{ textAlign: 'right', paddingRight: '1mm', fontSize: fontSmall, color: '#444', marginTop: '1px' }}>
          (≈ ${totalUsd.toFixed(2)} USD)
        </div>
      )}
      {monedaImpresion === 'USD' && tasaVES > 1 && (venta.monedasActivas?.includes('VES') || !venta.monedasActivas) && (
        <div style={{ textAlign: 'right', paddingRight: '1mm', fontSize: fontSmall, color: '#444', marginTop: '1px' }}>
          (≈ Bs. {(totalUsd * tasaVES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
        </div>
      )}
      {monedaImpresion === 'USD' && tasaCOP > 1 && venta.monedasActivas?.includes('COP') && (
        <div style={{ textAlign: 'right', paddingRight: '1mm', fontSize: fontSmall, color: '#444', marginTop: '1px' }}>
          (≈ COP ${(totalUsd * tasaCOP).toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 })})
        </div>
      )}

      {/* DETALLE DE FORMAS DE PAGO RECIBIDAS */}
      {pagosRecibidos.length > 0 && (
        <div style={{ borderTop: '1px dashed black', marginTop: es58 ? '5px' : '7px', paddingTop: '4px', fontSize: fontSmall, paddingRight: '1mm' }}>
          <strong style={{ fontSize: fontTable }}>PAGOS RECIBIDOS:</strong>
          {pagosRecibidos.map((p, i) => {
            const montoOriginal = Number(p.monto) || 0;
            let montoUSD = montoOriginal;
            if (p.moneda === 'VES' && tasaVES > 0) montoUSD = montoOriginal / tasaVES;
            else if (p.moneda === 'COP' && tasaCOP > 0) montoUSD = montoOriginal / tasaCOP;
            else if (p.moneda === 'BRL' && tasaBRL > 0) montoUSD = montoOriginal / tasaBRL;

            const montoEnMonedaImp = montoUSD * factorConversion;

            return (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px', gap: '4px' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {FORMA_LABEL[p.formaPago] || p.formaPago}
                  {p.moneda !== monedaImpresion && ` (${p.moneda} ${montoOriginal.toLocaleString(p.moneda === 'COP' ? 'es-CO' : undefined, { minimumFractionDigits: p.moneda === 'COP' ? 0 : 2 })})`}:
                </span>
                <strong style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>{simboloMoneda} {formatearMonto(montoEnMonedaImp)}</strong>
              </div>
            );
          })}
        </div>
      )}

      {/* VUELTO O CAMBIO ENTREGADO */}
      {vueltoUsd > 0.005 && (
        <div style={{ border: '1px solid black', marginTop: es58 ? '6px' : '8px', padding: es58 ? '3px' : '5px', fontSize: fontTable, textAlign: 'center', backgroundColor: '#fcfcfc' }}>
          <strong>*** VUELTO / CAMBIO ***</strong>
          <div style={{ fontSize: fontTitle, fontWeight: 'bold', marginTop: '2px' }}>
            {simboloMoneda} {formatearMonto(vueltoUsd * factorConversion)}
          </div>
          {monedaImpresion !== 'USD' && (
            <div style={{ fontSize: fontSmall, color: '#555', marginTop: '1px' }}>
              (≈ ${vueltoUsd.toFixed(2)} USD)
            </div>
          )}
        </div>
      )}

      {/* MENSAJE DE PIE DE PÁGINA */}
      <div style={{ textAlign: 'center', marginTop: es58 ? '8px' : '12px', fontSize: fontSmall }}>
        *** {empresa.mensajeTicket || 'GRACIAS POR SU COMPRA'} ***
      </div>
    </div>
  );
});

TicketVenta.displayName = 'TicketVenta';
