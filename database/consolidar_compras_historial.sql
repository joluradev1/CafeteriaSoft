/* ====================================================================================
   SCRIPT DE CONSOLIDACIÓN DE COMPRAS Y COMPRASDETALLE (DB_SJQVTA_V1)
   Objetivo: En la versión antigua, cada artículo de una factura de compra creaba
             una fila individual en la tabla Compras (cabecera) y una en ComprasDetalle.
             Este script unifica las cabeceras por (ProveedorId, NumeroFactura),
             sumando SubTotal, Impuesto y Total en una sola cabecera maestra,
             re-vinculando todos los ítems de ComprasDetalle a esa cabecera única,
             y eliminando las cabeceras redundantes.
   ==================================================================================== */

USE [DB_SJQVTA_V1];
GO

PRINT '==================================================';
PRINT 'INICIANDO CONSOLIDACIÓN DE COMPRAS Y DETALLES';
PRINT '==================================================';

BEGIN TRANSACTION;

BEGIN TRY
    -- 1. Estado inicial
    DECLARE @CantComprasInicial INT;
    DECLARE @CantDetallesInicial INT;
    SELECT @CantComprasInicial = COUNT(*) FROM dbo.Compras;
    SELECT @CantDetallesInicial = COUNT(*) FROM dbo.ComprasDetalle;

    PRINT 'Registros antes de consolidar:';
    PRINT '  - Compras (cabeceras): ' + CAST(@CantComprasInicial AS VARCHAR(10));
    PRINT '  - ComprasDetalle (ítems): ' + CAST(@CantDetallesInicial AS VARCHAR(10));

    -- 2. Identificar el MasterCompraId (MIN(Id)) y calcular los totales agrupados por factura y proveedor
    IF OBJECT_ID('tempdb..#MapeoCompras') IS NOT NULL DROP TABLE #MapeoCompras;

    ;WITH GruposFacturas AS (
        SELECT 
            ProveedorId, 
            NumeroFactura,
            MIN(Id) AS MasterCompraId,
            SUM(SubTotal) AS SumSubTotal,
            SUM(Impuesto) AS SumImpuesto,
            SUM(Total) AS SumTotal,
            MIN(FechaDocumento) AS MinFecha,
            MAX(Control) AS MasterControl
        FROM dbo.Compras
        GROUP BY ProveedorId, NumeroFactura
    )
    SELECT 
        c.Id AS OriginalCompraId,
        gf.MasterCompraId,
        gf.SumSubTotal,
        gf.SumImpuesto,
        gf.SumTotal,
        gf.MinFecha,
        gf.MasterControl
    INTO #MapeoCompras
    FROM dbo.Compras c
    JOIN GruposFacturas gf 
      ON c.ProveedorId = gf.ProveedorId 
     AND c.NumeroFactura = gf.NumeroFactura;

    -- 3. Re-asignar los ítems en ComprasDetalle para que apunten al MasterCompraId
    UPDATE cd
    SET cd.CompraId = m.MasterCompraId
    FROM dbo.ComprasDetalle cd
    JOIN #MapeoCompras m ON cd.CompraId = m.OriginalCompraId
    WHERE cd.CompraId <> m.MasterCompraId;

    PRINT '  -> ComprasDetalle re-vinculados exitosamente a sus cabeceras maestras.';

    -- 4. Actualizar la cabecera maestra con los totales reales consolidados de la factura
    UPDATE c
    SET 
        c.SubTotal = m.SumSubTotal,
        c.Impuesto = m.SumImpuesto,
        c.Total = m.SumTotal,
        c.FechaDocumento = ISNULL(c.FechaDocumento, m.MinFecha),
        c.Control = CASE WHEN c.Control IS NULL OR c.Control = '' THEN m.MasterControl ELSE c.Control END,
        c.Moneda = ISNULL(c.Moneda, 'COP'),
        c.TasaCambio = ISNULL(c.TasaCambio, 4000),
        c.TotalUSD = ISNULL(c.TotalUSD, ROUND(m.SumTotal / 4000.0, 4))
    FROM dbo.Compras c
    JOIN (
        SELECT DISTINCT MasterCompraId, SumSubTotal, SumImpuesto, SumTotal, MinFecha, MasterControl
        FROM #MapeoCompras
    ) m ON c.Id = m.MasterCompraId;

    PRINT '  -> Cabeceras maestras en Compras actualizadas con totales consolidados.';

    -- 5. Eliminar las cabeceras secundarias redundantes de Compras
    DELETE c
    FROM dbo.Compras c
    JOIN #MapeoCompras m ON c.Id = m.OriginalCompraId
    WHERE m.OriginalCompraId <> m.MasterCompraId;

    PRINT '  -> Cabeceras duplicadas eliminadas de Compras.';

    -- 6. Verificación final
    DECLARE @CantComprasFinal INT;
    DECLARE @CantDetallesFinal INT;
    SELECT @CantComprasFinal = COUNT(*) FROM dbo.Compras;
    SELECT @CantDetallesFinal = COUNT(*) FROM dbo.ComprasDetalle;

    PRINT '==================================================';
    PRINT 'Registros después de consolidar:';
    PRINT '  - Compras (facturas únicas): ' + CAST(@CantComprasFinal AS VARCHAR(10));
    PRINT '  - ComprasDetalle (ítems preservados): ' + CAST(@CantDetallesFinal AS VARCHAR(10));

    IF @CantDetallesInicial <> @CantDetallesFinal
    BEGIN
        RAISERROR('ERROR CRÍTICO: La cantidad de detalles cambió durante el proceso. Revirtiendo transacción.', 16, 1);
    END

    COMMIT TRANSACTION;
    PRINT '==================================================';
    PRINT '¡CONSOLIDACIÓN COMPLETADA Y CONFIRMADA CON ÉXITO!';
    PRINT '==================================================';

    IF OBJECT_ID('tempdb..#MapeoCompras') IS NOT NULL DROP TABLE #MapeoCompras;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT 'ERROR: ' + ERROR_MESSAGE();
    THROW;
END CATCH
GO
