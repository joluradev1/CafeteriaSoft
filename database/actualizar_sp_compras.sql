-- =====================================================================
-- SCRIPT DE AJUSTE PARA SQL SERVER: COMPRAS Y PROCEDIMIENTO ALMACENADO
-- Base de datos: Asegúrate de seleccionar la base de datos correcta (USE [TuBaseDatos];)
-- =====================================================================

-- 1. Asegurar columna DatosBorrador en la tabla Compras (si no existe)
IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_NAME = 'Compras' AND COLUMN_NAME = 'DatosBorrador'
)
BEGIN
    ALTER TABLE Compras ADD DatosBorrador NVARCHAR(MAX) NULL;
    PRINT 'Columna DatosBorrador agregada a Compras.';
END
GO

-- 2. Eliminar versión previa del procedimiento si existe
IF OBJECT_ID('dbo.sp_Compra_Registrar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compra_Registrar;
GO

-- 3. Crear el procedimiento con los 10 parámetros requeridos
CREATE PROCEDURE [dbo].[sp_Compra_Registrar]
    @ProveedorId INT,
    @NumeroFactura VARCHAR(50),
    @Control VARCHAR(50),
    @ArticuloId INT,
    @Cantidad DECIMAL(18,2),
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

    -- Si no se especifica el impuesto, calcular el 16% (o usar el monto enviado)
    IF @MontoImpuesto IS NULL
        SET @MontoImpuestoItem = @SubTotalItem * 0.16;
    ELSE
        SET @MontoImpuestoItem = @MontoImpuesto;

    SET @TotalItem = @SubTotalItem + @MontoImpuestoItem;

    BEGIN TRY
        BEGIN TRANSACTION;

            -- Buscar si ya existe la cabecera para esta factura y proveedor
            SELECT @CompraId = Id
            FROM Compras
            WHERE NumeroFactura = @NumeroFactura
              AND ProveedorId = @ProveedorId;

            IF @CompraId IS NULL
            BEGIN
                INSERT INTO Compras (
                    ProveedorId, NumeroFactura, Control, FechaDocumento, 
                    SubTotal, Impuesto, Total, Estado
                )
                VALUES (
                    @ProveedorId, @NumeroFactura, @Control, @FechaDoc, 
                    @SubTotalItem, @MontoImpuestoItem, @TotalItem, 1
                );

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

            -- Registrar el detalle del artículo
            INSERT INTO ComprasDetalle (CompraId, ArticuloId, Cantidad, CostoUnitario, MontoImpuesto)
            VALUES (@CompraId, @ArticuloId, @Cantidad, @CostoUnitario, @MontoImpuestoItem);

            -- Actualizar costo y precio en el catálogo de Artículos
            UPDATE Articulos
            SET CostoCompra = @CostoUnitario,
                PrecioVenta = @PrecioVenta
            WHERE Id = @ArticuloId;

            -- Actualizar o insertar en el inventario (Stock)
            IF EXISTS (SELECT 1 FROM Stock WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId)
            BEGIN
                UPDATE Stock
                SET Existencia = Existencia + @Cantidad
                WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId;
            END
            ELSE
            BEGIN
                INSERT INTO Stock (ArticuloId, AlmacenId, Existencia)
                VALUES (@ArticuloId, @AlmacenId, @Cantidad);
            END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END
GO

PRINT 'sp_Compra_Registrar actualizado exitosamente con 10 parámetros.';
GO
