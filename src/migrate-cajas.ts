import { AppDataSource } from "./data-source";

async function main() {
    try {
        await AppDataSource.initialize();
        
        // 1. Create SesionesCaja
        await AppDataSource.query(`
            IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'SesionesCaja')
            BEGIN
                CREATE TABLE SesionesCaja (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    UsuarioId INT NOT NULL,
                    FechaApertura DATETIME DEFAULT GETDATE(),
                    MontoInicial DECIMAL(18,2) NOT NULL,
                    FechaCierre DATETIME NULL,
                    MontoFinal DECIMAL(18,2) NULL,
                    Estado VARCHAR(20) DEFAULT 'Abierta',
                    CONSTRAINT FK_SesionesCaja_Usuarios FOREIGN KEY (UsuarioId) REFERENCES Usuarios(Id)
                );
            END
        `);
        console.log("Tabla SesionesCaja creada o ya existía.");

        // 2. Alter Ventas
        await AppDataSource.query(`
            IF NOT EXISTS (
                SELECT * FROM sys.columns 
                WHERE object_id = OBJECT_ID('Ventas') AND name = 'SesionCajaId'
            )
            BEGIN
                ALTER TABLE Ventas ADD SesionCajaId INT NULL;
                ALTER TABLE Ventas ADD CONSTRAINT FK_Ventas_SesionesCaja FOREIGN KEY (SesionCajaId) REFERENCES SesionesCaja(Id);
            END
        `);
        console.log("Columna SesionCajaId agregada a Ventas.");

        // 3. Alter sp_Venta_Registrar
        await AppDataSource.query(`
            ALTER PROCEDURE [dbo].[sp_Venta_Registrar]
                @ClienteId INT,
                @NumeroFactura NVARCHAR(50),
                @ArticuloId INT,
                @Cantidad DECIMAL(20,4),
                @PrecioVenta DECIMAL(20,4),
                @AlmacenId INT,
                @NombreNuevo NVARCHAR(150) = NULL,
                @CedulaNueva NVARCHAR(50) = NULL,
                @TelefonoNuevo NVARCHAR(50) = NULL,
                @DireccionNueva NVARCHAR(250) = NULL,
                @SesionCajaId INT = NULL
            AS
            BEGIN
                SET NOCOUNT ON;
                
                DECLARE @VentaId INT;
                DECLARE @CostoActual DECIMAL(20,4);
                
                -- Obtener costo actual del artículo
                SELECT @CostoActual = CostoCompra FROM Articulos WHERE Id = @ArticuloId;

                BEGIN TRY
                    BEGIN TRANSACTION;

                        -- 0. LÓGICA DE AUTO-CREACIÓN DE CLIENTE
                        -- Si el ID es 1 (Público General) pero enviamos una cédula, intentamos buscarlo o crearlo
                        IF (@ClienteId = 1 AND @CedulaNueva IS NOT NULL AND @CedulaNueva <> '')
                        BEGIN
                            -- Verificamos si la cédula ya existe para no duplicar
                            DECLARE @ExisteId INT;
                            SELECT @ExisteId = Id FROM Clientes WHERE Cedula_Rif = @CedulaNueva;

                            IF @ExisteId IS NOT NULL
                            BEGIN
                                SET @ClienteId = @ExisteId; -- Si existía, usamos ese ID
                            END
                            ELSE
                            BEGIN
                                -- Si no existe, lo insertamos
                                INSERT INTO Clientes (Nombre, Cedula_Rif, Telefono, Direccion)
                                VALUES (@NombreNuevo, @CedulaNueva, @TelefonoNuevo, @DireccionNueva);
                                
                                SET @ClienteId = SCOPE_IDENTITY(); -- Usamos el nuevo ID creado
                            END
                        END

                        -- 1. Intentar obtener el ID de la venta si la cabecera ya existe
                        SELECT @VentaId = Id FROM Ventas WHERE NumeroFactura = @NumeroFactura;

                        -- 2. Si no existe, crear la cabecera con el ClienteId final
                        IF @VentaId IS NULL
                        BEGIN
                            INSERT INTO Ventas (ClienteId, NumeroFactura, Fecha, SubTotal, Impuesto, Total, SesionCajaId)
                            VALUES (@ClienteId, @NumeroFactura, GETDATE(), (@Cantidad * @PrecioVenta), 0, (@Cantidad * @PrecioVenta), @SesionCajaId);
                            
                            SET @VentaId = SCOPE_IDENTITY();
                        END
                        ELSE
                        BEGIN
                            -- Si ya existe (estamos procesando el segundo artículo de la misma factura)
                            -- Actualizamos los totales sumando el nuevo item
                            UPDATE Ventas 
                            SET SubTotal = SubTotal + (@Cantidad * @PrecioVenta),
                                Total = Total + (@Cantidad * @PrecioVenta)
                            WHERE Id = @VentaId;
                        END

                        -- 3. Registrar Detalle
                        INSERT INTO VentasDetalle (VentaId, ArticuloId, Cantidad, PrecioUnitario, CostoHistorico)
                        VALUES (@VentaId, @ArticuloId, @Cantidad, @PrecioVenta, @CostoActual);

                        -- 4. Verificación de Stock
                        IF (SELECT ISNULL(Existencia, 0) FROM Stock WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId) < @Cantidad
                        BEGIN
                            RAISERROR('Stock insuficiente para el artículo seleccionado.', 16, 1);
                        END

                        -- 5. Descontar Stock
                        UPDATE Stock 
                        SET Existencia = Existencia - @Cantidad 
                        WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId;

                        IF @@ROWCOUNT = 0
                        BEGIN
                            RAISERROR('Error: No se encontró registro de stock para este artículo en el almacén %d.', 16, 1, @AlmacenId);
                        END

                    COMMIT TRANSACTION;
                END TRY
                BEGIN CATCH
                    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
                    THROW;
                END CATCH
            END;
        `);
        console.log("Procedimiento sp_Venta_Registrar alterado.");

        console.log("Migración completada exitosamente.");
    } catch (e) {
        console.error(e);
    } finally {
        await AppDataSource.destroy();
    }
}
main();
