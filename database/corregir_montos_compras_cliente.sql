-- ==========================================================================================
-- SCRIPT DE MIGRACIÓN Y CORRECCIÓN DE MONTOS EN COMPRAS (MULTIMONEDA VES / USD)
-- Base de Datos: Sistema VentasSoft (SQL Server)
-- Objetivo: Asegurar columnas de multimoneda y corregir facturas registradas en Bolívares (VES)
--           que quedaron guardadas con TotalUSD = Total (como si fuesen dólares) o con Moneda nula.
-- ==========================================================================================

-- 1. VERIFICAR Y AGREGAR COLUMNAS SI NO EXISTEN
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'TotalUSD')
BEGIN
    ALTER TABLE dbo.Compras ADD TotalUSD DECIMAL(18, 4) NULL;
    PRINT '-> Columna TotalUSD agregada a Compras.';
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'Moneda')
BEGIN
    ALTER TABLE dbo.Compras ADD Moneda VARCHAR(10) NULL;
    PRINT '-> Columna Moneda agregada a Compras.';
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'TasaCambio')
BEGIN
    ALTER TABLE dbo.Compras ADD TasaCambio DECIMAL(18, 4) NULL;
    PRINT '-> Columna TasaCambio agregada a Compras.';
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'TasaBCV')
BEGIN
    ALTER TABLE dbo.Compras ADD TasaBCV DECIMAL(18, 4) NULL;
    PRINT '-> Columna TasaBCV agregada a Compras.';
END
GO

-- 2. DECLARACIÓN DE VARIABLES Y OBTENCIÓN DE TASA ACTIVA
DECLARE @TasaVESActual DECIMAL(18, 4);

-- Consultar tasa activa desde ConfiguracionSistema (si existe)
IF OBJECT_ID('dbo.ConfiguracionSistema', 'U') IS NOT NULL
BEGIN
    SELECT @TasaVESActual = TRY_CAST(Valor AS DECIMAL(18, 4))
    FROM dbo.ConfiguracionSistema
    WHERE Clave = 'TASA_VES';
END

-- Si no hay tasa configurada o es <= 1, se asigna una tasa de referencia por defecto
IF @TasaVESActual IS NULL OR @TasaVESActual <= 1
BEGIN
    SET @TasaVESActual = 875.6505; -- Ajustar este valor a la tasa promedio deseada si aplica
END

PRINT '-> Tasa VES de referencia utilizada: ' + CAST(@TasaVESActual AS VARCHAR(20));

-- 3. TRANSACCIÓN DE CORRECCIÓN
BEGIN TRANSACTION;

BEGIN TRY
    -- ==========================================================================================
    -- CASO 1: Facturas con Moneda = 'VES', pero donde TotalUSD es NULO o igual a Total (error 1:1)
    -- ==========================================================================================
    UPDATE dbo.Compras
    SET 
        TasaCambio = CASE WHEN ISNULL(TasaCambio, 0) > 1 THEN TasaCambio ELSE @TasaVESActual END,
        TotalUSD = ROUND(Total / (CASE WHEN ISNULL(TasaCambio, 0) > 1 THEN TasaCambio ELSE @TasaVESActual END), 4)
    WHERE Moneda = 'VES'
      AND (TotalUSD IS NULL OR TotalUSD = Total);

    PRINT '-> Caso 1 (Moneda VES con paridad errónea) actualizado: ' + CAST(@@ROWCOUNT AS VARCHAR(10)) + ' filas.';

    -- ==========================================================================================
    -- CASO 2: Facturas donde Moneda es NULA o VACÍA
    -- Asume que fueron compras registradas en Bolívares (común en registros históricos locales)
    -- ==========================================================================================
    UPDATE dbo.Compras
    SET 
        Moneda = 'VES',
        TasaCambio = CASE WHEN ISNULL(TasaCambio, 0) > 1 THEN TasaCambio ELSE @TasaVESActual END,
        TotalUSD = ROUND(Total / (CASE WHEN ISNULL(TasaCambio, 0) > 1 THEN TasaCambio ELSE @TasaVESActual END), 4)
    WHERE (Moneda IS NULL OR LTRIM(RTRIM(Moneda)) = '')
      AND Total > 0;

    PRINT '-> Caso 2 (Moneda Nula o Vacía) actualizado a VES: ' + CAST(@@ROWCOUNT AS VARCHAR(10)) + ' filas.';

    -- ==========================================================================================
    -- CASO 3: Facturas guardadas erróneamente como 'USD' debido al selector por defecto,
    -- pero que tienen registrada una Tasa de Cambio (> 1) y TotalUSD = Total
    -- (El usuario tipeó en Bs., la tasa de cambio era en Bs., pero se guardó con etiqueta USD)
    -- ==========================================================================================
    UPDATE dbo.Compras
    SET 
        Moneda = 'VES',
        TotalUSD = ROUND(Total / TasaCambio, 4)
    WHERE Moneda = 'USD'
      AND TasaCambio > 1
      AND TotalUSD = Total;

    PRINT '-> Caso 3 (Moneda USD con Tasa VES y TotalUSD=Total) corregido a VES: ' + CAST(@@ROWCOUNT AS VARCHAR(10)) + ' filas.';

    COMMIT TRANSACTION;
    PRINT '-> Transacción completada con éxito.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    PRINT '-> Error durante la corrección: ' + ERROR_MESSAGE();
END CATCH
GO

-- 4. CONSULTA DE VERIFICACIÓN (Muestra las últimas 25 facturas para auditar los resultados)
SELECT TOP 25
    c.Id,
    c.NumeroFactura,
    c.FechaDocumento AS Fecha,
    c.Total AS MontoOriginal,
    c.Moneda,
    c.TasaCambio,
    c.TotalUSD AS EquivalenteUSD,
    p.RazonSocial AS Proveedor
FROM dbo.Compras c
LEFT JOIN dbo.Proveedores p ON c.ProveedorId = p.Id
ORDER BY c.Id DESC;
GO
