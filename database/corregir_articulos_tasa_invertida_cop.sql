-- ==========================================================================================
-- SCRIPT: Corrección de Artículos y Compras en COP afectados por Tasa BCV (Multimoneda)
-- Descripción:
--   1. Corrige facturas en Compras con Moneda = 'COP' que guardaron TasaCambio < 1000 (Tasa BCV).
--   2. Recalcula CostoCompraUSD, CostoCompraVES, PrecioVentaUSD y PrecioVentaVES a partir de
--      CostoCompraCOP y PrecioVentaCOP usando las tasas activas del sistema (TASA_COP y TASA_VES).
--   3. Sincroniza cualquier artículo con columnas multimoneda en 0 o desfasadas.
-- ==========================================================================================

SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    -- 1. Obtener tasas actuales configuradas en el sistema
    DECLARE @TasaCOP DECIMAL(18, 4) = (
        SELECT TOP 1 TRY_CAST(Valor AS DECIMAL(18, 4))
        FROM ConfiguracionSistema
        WHERE Clave = 'TASA_COP'
    );
    DECLARE @TasaVES DECIMAL(18, 4) = (
        SELECT TOP 1 TRY_CAST(Valor AS DECIMAL(18, 4))
        FROM ConfiguracionSistema
        WHERE Clave = 'TASA_VES'
    );

    IF @TasaCOP IS NULL OR @TasaCOP <= 0 SET @TasaCOP = 4000;
    IF @TasaVES IS NULL OR @TasaVES <= 0 SET @TasaVES = 893.2173;

    PRINT CONCAT('Usando tasas del sistema -> TASA_COP: ', @TasaCOP, ' | TASA_VES: ', @TasaVES);

    -- 2. Corregir cabeceras de compras en COP que quedaron con la tasa BCV (< 1000)
    UPDATE Compras
    SET TasaCambio = @TasaCOP,
        TotalUSD = ROUND(Total / @TasaCOP, 2)
    WHERE Moneda = 'COP'
      AND TasaCambio < 1000;

    PRINT CONCAT('Compras en COP corregidas: ', @@ROWCOUNT);

    -- 3. Corregir Costos (USD y VES) en artículos donde CostoCompraCOP quedó igual a CostoCompraVES
    --    o donde CostoCompraUSD quedó igual a CostoCompraCOP (> 500)
    UPDATE Articulos
    SET CostoCompra    = ROUND(CostoCompraCOP / @TasaCOP, 4),
        CostoCompraUSD = ROUND(CostoCompraCOP / @TasaCOP, 4),
        CostoCompraVES = ROUND((CostoCompraCOP / @TasaCOP) * @TasaVES, 2)
    WHERE ISNULL(CostoCompraCOP, 0) > 0
      AND (
          ABS(ISNULL(CostoCompraCOP, 0) - ISNULL(CostoCompraVES, 0)) < 0.05
          OR (ISNULL(CostoCompraUSD, 0) > 500 AND ABS(ISNULL(CostoCompraUSD, 0) - ISNULL(CostoCompraCOP, 0)) < 0.05)
          OR ABS(ISNULL(CostoCompraCOP, 0) - ROUND(ISNULL(CostoCompraUSD, CostoCompra) * @TasaCOP, 2)) > 50
      );

    PRINT CONCAT('Artículos con CostoCompra multimoneda corregido: ', @@ROWCOUNT);

    -- 4. Corregir Precios de Venta (USD y VES) tomando como fuente PrecioVentaCOP
    --    para todos los artículos desincronizados (ej. Gatorade 500ml, Electrolit, Pedialyte, etc.)
    UPDATE Articulos
    SET PrecioVenta    = ROUND(PrecioVentaCOP / @TasaCOP, 4),
        PrecioVentaUSD = ROUND(PrecioVentaCOP / @TasaCOP, 4),
        PrecioVentaCOP = ROUND(PrecioVentaCOP, 0),
        PrecioVentaVES = ROUND((PrecioVentaCOP / @TasaCOP) * @TasaVES, 2)
    WHERE ISNULL(PrecioVentaCOP, 0) > 0
      AND (
          ABS(ISNULL(PrecioVentaCOP, 0) - ISNULL(PrecioVentaVES, 0)) < 0.05
          OR ABS(ISNULL(PrecioVentaCOP, 0) - ROUND(ISNULL(PrecioVentaUSD, PrecioVenta) * @TasaCOP, 0)) > 10
          OR ABS(ISNULL(PrecioVentaUSD, 0) - ISNULL(PrecioVenta, 0)) > 0.001
      );

    PRINT CONCAT('Artículos con PrecioVenta multimoneda corregido desde COP: ', @@ROWCOUNT);

    -- 5. Rellenar columnas COP/VES que estén en 0 cuando el artículo sí tiene PrecioVentaUSD > 0
    UPDATE Articulos
    SET PrecioVentaCOP = CASE WHEN ISNULL(PrecioVentaCOP, 0) <= 0 THEN ROUND(ISNULL(PrecioVentaUSD, PrecioVenta) * @TasaCOP, 0) ELSE PrecioVentaCOP END,
        PrecioVentaVES = CASE WHEN ISNULL(PrecioVentaVES, 0) <= 0 THEN ROUND(ISNULL(PrecioVentaUSD, PrecioVenta) * @TasaVES, 2) ELSE PrecioVentaVES END
    WHERE ISNULL(PrecioVentaUSD, PrecioVenta) > 0
      AND (ISNULL(PrecioVentaCOP, 0) <= 0 OR ISNULL(PrecioVentaVES, 0) <= 0);

    COMMIT TRANSACTION;
    PRINT 'Corrección completada exitosamente.';

    -- 6. Verificación final: debe devolver 0 filas desincronizadas
    SELECT 
        Id,
        Codigo,
        Nombre,
        CostoCompraUSD,
        CostoCompraCOP,
        CostoCompraVES,
        PrecioVentaUSD,
        PrecioVentaCOP,
        PrecioVentaVES,
        ROUND(PrecioVentaUSD * @TasaCOP, 0) AS PrecioCOP_CalculadoEnCaja
    FROM Articulos
    WHERE ABS(ISNULL(PrecioVentaCOP, 0) - ROUND(ISNULL(PrecioVentaUSD, PrecioVenta) * @TasaCOP, 0)) > 10;

END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

