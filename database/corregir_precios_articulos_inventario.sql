-- ==============================================================================
-- SCRIPT: Corrección Definitiva de Precios y Costos en Artículos (Inventario)
-- Descripción:
--   Convierte los precios y costos de la tabla Articulos que quedaron guardados
--   en Pesos Colombianos (COP) (ej. 10.000, 17.000) a su valor base en USD (ej. 2.50, 4.25).
--   Deja asignados correctamente:
--     - PrecioVentaCOP y CostoCompraCOP (con el valor facial en Pesos)
--     - PrecioVentaUSD y CostoCompraUSD (con el valor base en Dólares)
--     - PrecioVenta y CostoCompra (con el valor base en Dólares)
--     - PrecioVentaVES y CostoCompraVES (con el valor en Bolívares según tasa)
-- ==============================================================================

SET NOCOUNT ON;

DECLARE @TasaCOP DECIMAL(18, 4) = 4000.0;
DECLARE @TasaVES DECIMAL(18, 4) = 883.40;

PRINT '----------------------------------------------------------------------';
PRINT 'Iniciando corrección de precios y costos en Articulos...';
PRINT 'Tasa COP: ' + CAST(@TasaCOP AS VARCHAR(20));
PRINT 'Tasa VES: ' + CAST(@TasaVES AS VARCHAR(20));
PRINT '----------------------------------------------------------------------';

-- Paso 1: Asegurar que PrecioVentaCOP y CostoCompraCOP tengan el valor facial en pesos
-- Si el precio facial está en PrecioVenta o PrecioVentaUSD (> 500), lo respaldamos en PrecioVentaCOP
UPDATE Articulos
SET 
    PrecioVentaCOP = CASE 
        WHEN ISNULL(PrecioVentaCOP, 0) > 500 THEN PrecioVentaCOP
        WHEN ISNULL(PrecioVentaUSD, 0) > 500 THEN PrecioVentaUSD
        WHEN ISNULL(PrecioVenta, 0) > 500 THEN PrecioVenta
        ELSE ISNULL(PrecioVentaCOP, PrecioVenta)
    END,
    CostoCompraCOP = CASE 
        WHEN ISNULL(CostoCompraCOP, 0) > 500 THEN CostoCompraCOP
        WHEN ISNULL(CostoCompraUSD, 0) > 500 THEN CostoCompraUSD
        WHEN ISNULL(CostoCompra, 0) > 500 THEN CostoCompra
        ELSE ISNULL(CostoCompraCOP, CostoCompra)
    END
WHERE PrecioVenta > 500 OR PrecioVentaUSD > 500 OR CostoCompra > 500 OR CostoCompraUSD > 500;

PRINT '  -> Paso 1 (Respaldo en columnas COP): ' + CAST(@@ROWCOUNT AS VARCHAR(10)) + ' artículos actualizados.';

-- Paso 2: Normalizar las columnas base (USD y generales) dividiendo entre la tasa COP (4000)
UPDATE Articulos
SET 
    PrecioVenta = ROUND(PrecioVentaCOP / @TasaCOP, 4),
    PrecioVentaUSD = ROUND(PrecioVentaCOP / @TasaCOP, 4),
    CostoCompra = ROUND(CostoCompraCOP / @TasaCOP, 4),
    CostoCompraUSD = ROUND(CostoCompraCOP / @TasaCOP, 4),
    PrecioVentaVES = ROUND(ROUND(PrecioVentaCOP / @TasaCOP, 4) * @TasaVES, 2),
    CostoCompraVES = ROUND(ROUND(CostoCompraCOP / @TasaCOP, 4) * @TasaVES, 2)
WHERE (PrecioVenta > 500 OR PrecioVentaUSD > 500 OR CostoCompra > 500 OR CostoCompraUSD > 500)
  AND ISNULL(PrecioVentaCOP, 0) > 0;

PRINT '  -> Paso 2 (Conversión a USD base): ' + CAST(@@ROWCOUNT AS VARCHAR(10)) + ' artículos corregidos.';

-- Paso 3: Verificación del artículo ejemplo (Loratadina 7705451000106)
SELECT 
    Codigo,
    Nombre,
    PrecioVenta AS [PrecioBaseUSD],
    PrecioVentaUSD AS [PrecioUSD],
    PrecioVentaCOP AS [PrecioCOP],
    CostoCompra AS [CostoBaseUSD],
    CostoCompraCOP AS [CostoCOP]
FROM Articulos
WHERE Codigo = '7705451000106';

PRINT '----------------------------------------------------------------------';
PRINT '¡Corrección de artículos e inventario completada exitosamente!';
PRINT '----------------------------------------------------------------------';
