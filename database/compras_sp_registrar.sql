-- Corrige sp_Compra_Registrar: una cabecera en Compras por factura,
-- un registro en ComprasDetalle por cada ítem.

IF OBJECT_ID('dbo.sp_Compra_Registrar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compra_Registrar;
GO

CREATE PROCEDURE [dbo].[sp_Compra_Registrar]
    @ProveedorId INT,
    @NumeroFactura VARCHAR(50),
    @Control VARCHAR(50),
    @ArticuloId INT,
    @Cantidad INT,
    @CostoUnitario DECIMAL(18,2),
    @PrecioVenta DECIMAL(18,2),
    @AlmacenId INT = 4,
    @MontoImpuesto DECIMAL(18,2) = NULL,
    @FechaDocumento DATETIME = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @CompraId INT;
    DECLARE @SubTotalItem DECIMAL(18,2) = (@Cantidad * @CostoUnitario);
    DECLARE @MontoImpuestoItem DECIMAL(18,2);
    DECLARE @TotalItem DECIMAL(18,2);
    DECLARE @FechaDoc DATETIME = ISNULL(@FechaDocumento, GETDATE());

    IF @MontoImpuesto IS NULL
        SET @MontoImpuestoItem = @SubTotalItem * 0.19;
    ELSE
        SET @MontoImpuestoItem = @MontoImpuesto;

    SET @TotalItem = @SubTotalItem + @MontoImpuestoItem;

    BEGIN TRY
        BEGIN TRANSACTION;

            SELECT @CompraId = Id
            FROM Compras
            WHERE NumeroFactura = @NumeroFactura
              AND ProveedorId = @ProveedorId;

            IF @CompraId IS NULL
            BEGIN
                INSERT INTO Compras (ProveedorId, NumeroFactura, Control, FechaDocumento, SubTotal, Impuesto, Total, Estado)
                VALUES (@ProveedorId, @NumeroFactura, @Control, @FechaDoc, @SubTotalItem, @MontoImpuestoItem, @TotalItem, 1);

                SET @CompraId = SCOPE_IDENTITY();
            END
            ELSE
            BEGIN
                UPDATE Compras
                SET SubTotal = SubTotal + @SubTotalItem,
                    Impuesto = Impuesto + @MontoImpuestoItem,
                    Total = Total + @TotalItem
                WHERE Id = @CompraId;
            END

            INSERT INTO ComprasDetalle (CompraId, ArticuloId, Cantidad, CostoUnitario, MontoImpuesto)
            VALUES (@CompraId, @ArticuloId, @Cantidad, @CostoUnitario, @MontoImpuestoItem);

            UPDATE Articulos
            SET CostoCompra = @CostoUnitario,
                PrecioVenta = @PrecioVenta
            WHERE Id = @ArticuloId;

            IF EXISTS (SELECT 1 FROM Stock WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId)
                UPDATE Stock
                SET Existencia = Existencia + @Cantidad
                WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId;
            ELSE
                INSERT INTO Stock (ArticuloId, AlmacenId, Existencia)
                VALUES (@ArticuloId, @AlmacenId, @Cantidad);

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END
GO
