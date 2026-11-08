-- ==============================================================================
-- SCRIPT: Normalización de Moneda para Bases de Datos Heredadas (Legacy a Multimoneda)
-- Descripción:
--   Convierte el historial de Ventas, VentasDetalle y Compras que estaban guardados
--   directamente en Pesos Colombianos (COP) al estándar moderno en USD base.
-- Parámetros:
--   @TasaCOP: Tasa histórica promedio a aplicar (por defecto: 4000.0)
--   @TasaVES: Tasa de referencia en Bs. (por defecto: 883.40)
-- ==============================================================================

USE [DB_SJQVTA_V1]; -- Cambiar por el nombre de la BD si aplica
GO

SET NOCOUNT ON;

DECLARE @TasaCOP DECIMAL(18, 4) = 4000.0;
DECLARE @TasaVES DECIMAL(18, 4) = 883.40;

PRINT '----------------------------------------------------------------------';
PRINT 'Iniciando normalización de base de datos heredada...';
PRINT 'Tasa COP aplicada: ' + CAST(@TasaCOP AS VARCHAR(20));
PRINT 'Tasa VES aplicada: ' + CAST(@TasaVES AS VARCHAR(20));
PRINT '----------------------------------------------------------------------';

-- 1. Normalizar VentasDetalle (donde la venta cabecera aún no tenga TotalUSD o PrecioUnitario > 500)
PRINT 'Paso 1: Normalizando VentasDetalle...';
UPDATE vd
SET 
    vd.PrecioUnitario = ROUND(vd.PrecioUnitario / @TasaCOP, 4),
    vd.CostoHistorico = ROUND(ISNULL(vd.CostoHistorico, 0) / @TasaCOP, 4)
FROM VentasDetalle vd
INNER JOIN Ventas v ON vd.VentaId = v.Id
WHERE v.TotalUSD IS NULL OR vd.PrecioUnitario > 500;

PRINT '  -> VentasDetalle normalizadas: ' + CAST(@@ROWCOUNT AS VARCHAR(10));

-- 2. Normalizar Ventas (Cabecera)
PRINT 'Paso 2: Normalizando tabla Ventas...';
UPDATE Ventas
SET 
    TotalUSD = ROUND(Total / @TasaCOP, 4),
    Total = ROUND(Total / @TasaCOP, 4),
    SubTotal = ROUND(ISNULL(SubTotal, Total) / @TasaCOP, 4),
    TasaCOP = @TasaCOP,
    TasaVES = @TasaVES
WHERE TotalUSD IS NULL OR Total > 500;

PRINT '  -> Ventas normalizadas: ' + CAST(@@ROWCOUNT AS VARCHAR(10));

-- 3. Normalizar Articulos (por si quedó alguno con precio/costo base facial en pesos)
PRINT 'Paso 3: Verificando Articulos con precios antiguos...';
UPDATE Articulos
SET 
    PrecioVenta = ISNULL(PrecioVentaUSD, ROUND(PrecioVenta / @TasaCOP, 4)),
    CostoCompra = ISNULL(CostoCompraUSD, ROUND(CostoCompra / @TasaCOP, 4)),
    PrecioVentaUSD = ISNULL(PrecioVentaUSD, ROUND(PrecioVenta / @TasaCOP, 4)),
    CostoCompraUSD = ISNULL(CostoCompraUSD, ROUND(CostoCompra / @TasaCOP, 4)),
    PrecioVentaCOP = ISNULL(PrecioVentaCOP, PrecioVenta),
    CostoCompraCOP = ISNULL(CostoCompraCOP, CostoCompra)
WHERE PrecioVenta > 500 OR CostoCompra > 500;

PRINT '  -> Articulos ajustados: ' + CAST(@@ROWCOUNT AS VARCHAR(10));

-- 4. Normalizar Compras (por si alguna compra vieja tiene TotalUSD NULL)
PRINT 'Paso 4: Normalizando Compras históricas...';
UPDATE Compras
SET 
    TotalUSD = ROUND(Total / @TasaCOP, 4),
    Moneda = 'COP',
    TasaCambio = @TasaCOP
WHERE TotalUSD IS NULL;

PRINT '  -> Compras normalizadas: ' + CAST(@@ROWCOUNT AS VARCHAR(10));

PRINT '----------------------------------------------------------------------';
PRINT '¡Normalización completada exitosamente!';
PRINT '----------------------------------------------------------------------';
GO
