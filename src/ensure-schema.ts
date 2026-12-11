import { AppDataSource } from "./data-source";

export async function asegurarEsquemaCompras(): Promise<void> {
    try {
        // 1. Asegurar columna DatosBorrador en Compras
        await AppDataSource.query(`
            IF NOT EXISTS (
                SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS 
                WHERE TABLE_NAME = 'Compras' AND COLUMN_NAME = 'DatosBorrador'
            )
            BEGIN
                ALTER TABLE Compras ADD DatosBorrador NVARCHAR(MAX) NULL;
            END
        `);

        // 2. Asegurar que sp_Compra_Registrar esté actualizado con los 10 parámetros
        const paramCount = await AppDataSource.query(`
            SELECT COUNT(1) as total
            FROM sys.parameters
            WHERE object_id = OBJECT_ID('dbo.sp_Compra_Registrar')
        `);
        const totalParams = paramCount[0]?.total || 0;

        if (totalParams < 10) {
            console.log(`[SCHEMA] Actualizando sp_Compra_Registrar en BD (parámetros actuales: ${totalParams}, requeridos: 10)...`);
            await AppDataSource.query(`
                IF OBJECT_ID('dbo.sp_Compra_Registrar', 'P') IS NOT NULL
                    DROP PROCEDURE dbo.sp_Compra_Registrar;
            `);
            await AppDataSource.query(`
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
            `);
            console.log("✅ [SCHEMA] sp_Compra_Registrar actualizado con éxito.");
        }

        // 3. Asegurar que las notificaciones de cierre de caja estén activas si hay correo configurado
        await AppDataSource.query(`
            IF EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = 'GERENTE_EMAIL' AND LEN(ISNULL(Valor, '')) > 3)
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = 'NOTIFICACIONES_CIERRE_ACTIVO')
                    INSERT INTO ConfiguracionSistema (Clave, Valor, Descripcion) VALUES ('NOTIFICACIONES_CIERRE_ACTIVO', '1', 'Habilitar notificaciones automáticas al cerrar caja');
                ELSE
                    UPDATE ConfiguracionSistema SET Valor = '1' WHERE Clave = 'NOTIFICACIONES_CIERRE_ACTIVO' AND Valor = '0';
            END

            -- Asegurar columna NombreCompleto en Usuarios
            IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Usuarios') AND name = 'NombreCompleto')
            BEGIN
                ALTER TABLE Usuarios ADD NombreCompleto NVARCHAR(150) NULL;
            END

            -- Asegurar columnas de Auditoría y Arqueo de Caja del Supervisor en SesionesCaja
            IF COL_LENGTH('dbo.SesionesCaja', 'ObservacionesSupervisor') IS NULL
                ALTER TABLE dbo.SesionesCaja ADD ObservacionesSupervisor NVARCHAR(MAX) NULL;

            IF COL_LENGTH('dbo.SesionesCaja', 'EstadoAuditoria') IS NULL
                ALTER TABLE dbo.SesionesCaja ADD EstadoAuditoria VARCHAR(30) DEFAULT 'PENDIENTE' NOT NULL;

            IF COL_LENGTH('dbo.SesionesCaja', 'AuditadoPorUsuarioId') IS NULL
                ALTER TABLE dbo.SesionesCaja ADD AuditadoPorUsuarioId INT NULL;

            IF COL_LENGTH('dbo.SesionesCaja', 'FechaAuditoria') IS NULL
                ALTER TABLE dbo.SesionesCaja ADD FechaAuditoria DATETIME NULL;

            IF COL_LENGTH('dbo.SesionesCaja', 'MontoRecibidoFisico') IS NULL
                ALTER TABLE dbo.SesionesCaja ADD MontoRecibidoFisico DECIMAL(18,2) NULL;

            IF COL_LENGTH('dbo.SesionesCaja', 'DetalleAuditoria') IS NULL
                ALTER TABLE dbo.SesionesCaja ADD DetalleAuditoria NVARCHAR(MAX) NULL;

            IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE object_id = OBJECT_ID('dbo.FK_SesionesCaja_AuditadoPor'))
            BEGIN
                ALTER TABLE dbo.SesionesCaja ADD CONSTRAINT FK_SesionesCaja_AuditadoPor FOREIGN KEY (AuditadoPorUsuarioId) REFERENCES dbo.Usuarios(Id);
            END

            -- =========================================================================
            -- 4. ESQUEMA CAFETERÍA / HELADERÍA / REPOSTERÍA (Recetas, Insumos, Mermas y Producción)
            -- =========================================================================
            IF COL_LENGTH('dbo.Articulos', 'TipoArticulo') IS NULL
                ALTER TABLE dbo.Articulos ADD TipoArticulo VARCHAR(20) NOT NULL CONSTRAINT DF_Articulos_TipoArticulo DEFAULT 'REVENTA';

            IF COL_LENGTH('dbo.Articulos', 'UnidadMedida') IS NULL
                ALTER TABLE dbo.Articulos ADD UnidadMedida VARCHAR(20) NOT NULL CONSTRAINT DF_Articulos_UnidadMedida DEFAULT 'und';

            IF COL_LENGTH('dbo.Articulos', 'RendimientoLote') IS NULL
                ALTER TABLE dbo.Articulos ADD RendimientoLote DECIMAL(18,4) NOT NULL CONSTRAINT DF_Articulos_RendimientoLote DEFAULT 1;

            IF COL_LENGTH('dbo.Articulos', 'StockMinimo') IS NULL
                ALTER TABLE dbo.Articulos ADD StockMinimo DECIMAL(18,4) NOT NULL CONSTRAINT DF_Articulos_StockMinimo DEFAULT 0;

            -- Asegurar soporte decimal en Stock.Existencia para gramos, mililitros, litros, etc.
            ALTER TABLE dbo.Stock ALTER COLUMN Existencia DECIMAL(18,4) NOT NULL;

            -- Tabla de Recetas / Escandallos (Insumos por producto preparado o lote de producción)
            IF OBJECT_ID('dbo.ArticuloRecetas', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.ArticuloRecetas (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    ArticuloPadreId INT NOT NULL,
                    InsumoId INT NOT NULL,
                    CantidadRequerida DECIMAL(18,4) NOT NULL,
                    MermaPorcentaje DECIMAL(5,2) NOT NULL DEFAULT 0,
                    EsOpcional BIT NOT NULL DEFAULT 0,
                    GrupoModificador VARCHAR(60) NULL,
                    Notas VARCHAR(200) NULL,
                    FechaCreacion DATETIME NOT NULL DEFAULT GETDATE(),
                    CONSTRAINT FK_ArticuloRecetas_Padre FOREIGN KEY (ArticuloPadreId) REFERENCES dbo.Articulos(Id),
                    CONSTRAINT FK_ArticuloRecetas_Insumo FOREIGN KEY (InsumoId) REFERENCES dbo.Articulos(Id)
                );
            END

            -- Tabla de Mermas de Inventario (Caducidad, Derretimiento de Helado, Degustación, Calibración Barista, Rotura, Consumo Personal)
            IF OBJECT_ID('dbo.MermasInventario', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.MermasInventario (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    ArticuloId INT NOT NULL,
                    AlmacenId INT NOT NULL DEFAULT 4,
                    TipoMerma VARCHAR(40) NOT NULL,
                    Cantidad DECIMAL(18,4) NOT NULL,
                    UnidadMedida VARCHAR(20) NULL,
                    CostoUnitarioUSD DECIMAL(18,4) NOT NULL DEFAULT 0,
                    CostoTotalUSD DECIMAL(18,4) NOT NULL DEFAULT 0,
                    Motivo VARCHAR(300) NOT NULL,
                    UsuarioId INT NULL,
                    UsuarioNombre VARCHAR(100) NULL,
                    Fecha DATETIME NOT NULL DEFAULT GETDATE(),
                    CONSTRAINT FK_MermasInventario_Articulo FOREIGN KEY (ArticuloId) REFERENCES dbo.Articulos(Id)
                );
            END

            -- Tabla de Órdenes de Producción Interna (Horneado de Galletas, Tortas, Bases de Helado, Jarabes)
            IF OBJECT_ID('dbo.OrdenesProduccion', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.OrdenesProduccion (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    ArticuloId INT NOT NULL,
                    AlmacenId INT NOT NULL DEFAULT 4,
                    CantidadProducida DECIMAL(18,4) NOT NULL,
                    CostoTotalInsumosUSD DECIMAL(18,4) NOT NULL DEFAULT 0,
                    CostoUnitarioResultanteUSD DECIMAL(18,4) NOT NULL DEFAULT 0,
                    Observaciones VARCHAR(300) NULL,
                    DetalleInsumosJson NVARCHAR(MAX) NULL,
                    UsuarioId INT NULL,
                    UsuarioNombre VARCHAR(100) NULL,
                    Fecha DATETIME NOT NULL DEFAULT GETDATE(),
                    Estado INT NOT NULL DEFAULT 1,
                    CONSTRAINT FK_OrdenesProduccion_Articulo FOREIGN KEY (ArticuloId) REFERENCES dbo.Articulos(Id)
                );
            END

            -- Tabla de Ubicaciones físicas (Estante 1, Vitrina 1, Nevera 1, etc.)
            IF OBJECT_ID('dbo.Ubicaciones', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Ubicaciones (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    Nombre NVARCHAR(120) NOT NULL,
                    Descripcion NVARCHAR(250) NULL,
                    Activo BIT NOT NULL CONSTRAINT DF_Ubicaciones_Activo DEFAULT 1,
                    FechaCreacion DATETIME NOT NULL CONSTRAINT DF_Ubicaciones_Fecha DEFAULT GETDATE()
                );
                CREATE UNIQUE INDEX UX_Ubicaciones_Nombre ON dbo.Ubicaciones(Nombre);
            END

            -- Columnas de estado lógico y ubicación física en Articulos
            IF COL_LENGTH('dbo.Articulos', 'Activo') IS NULL
                ALTER TABLE dbo.Articulos ADD Activo BIT NOT NULL CONSTRAINT DF_Articulos_Activo DEFAULT 1;

            IF COL_LENGTH('dbo.Articulos', 'FechaInhabilitacion') IS NULL
                ALTER TABLE dbo.Articulos ADD FechaInhabilitacion DATETIME NULL;

            IF COL_LENGTH('dbo.Articulos', 'MotivoInhabilitacion') IS NULL
                ALTER TABLE dbo.Articulos ADD MotivoInhabilitacion NVARCHAR(250) NULL;

            IF COL_LENGTH('dbo.Articulos', 'UbicacionId') IS NULL
                ALTER TABLE dbo.Articulos ADD UbicacionId INT NULL;

            IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE object_id = OBJECT_ID('dbo.FK_Articulos_Ubicacion'))
            BEGIN
                ALTER TABLE dbo.Articulos ADD CONSTRAINT FK_Articulos_Ubicacion FOREIGN KEY (UbicacionId) REFERENCES dbo.Ubicaciones(Id);
            END

            -- Tabla de Ventas Suspendidas / Cotizaciones en Espera
            IF OBJECT_ID('dbo.VentasSuspendidas', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.VentasSuspendidas (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    Codigo NVARCHAR(40) NOT NULL,
                    UsuarioId INT NULL,
                    UsuarioNombre NVARCHAR(120) NULL,
                    ClienteId INT NULL,
                    ClienteNombre NVARCHAR(200) NULL,
                    ClienteCedula NVARCHAR(50) NULL,
                    ClienteTelefono NVARCHAR(50) NULL,
                    ClienteDireccion NVARCHAR(250) NULL,
                    Nota NVARCHAR(300) NULL,
                    ItemsJson NVARCHAR(MAX) NOT NULL,
                    PagosJson NVARCHAR(MAX) NULL,
                    DescuentoPorcentaje DECIMAL(18,2) NOT NULL CONSTRAINT DF_VS_DescPct DEFAULT 0,
                    DescuentoUSD DECIMAL(18,4) NOT NULL CONSTRAINT DF_VS_DescUSD DEFAULT 0,
                    TotalUSD DECIMAL(18,4) NOT NULL CONSTRAINT DF_VS_TotalUSD DEFAULT 0,
                    Estado NVARCHAR(20) NOT NULL CONSTRAINT DF_VS_Estado DEFAULT 'ACTIVA',
                    FechaCreacion DATETIME NOT NULL CONSTRAINT DF_VS_FechaCreacion DEFAULT GETDATE(),
                    FechaActualizacion DATETIME NOT NULL CONSTRAINT DF_VS_FechaAct DEFAULT GETDATE()
                );
            END

            -- Tablas de Toma de Inventario Rápido
            IF OBJECT_ID('dbo.TomasInventario', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.TomasInventario (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    Codigo NVARCHAR(40) NOT NULL,
                    AlmacenId INT NOT NULL CONSTRAINT DF_TI_Almacen DEFAULT 4,
                    UbicacionId INT NULL,
                    CategoriaId INT NULL,
                    ModoCiego BIT NOT NULL CONSTRAINT DF_TI_ModoCiego DEFAULT 0,
                    Estado NVARCHAR(20) NOT NULL CONSTRAINT DF_TI_Estado DEFAULT 'EN_PROCESO',
                    Observacion NVARCHAR(300) NULL,
                    UsuarioId INT NULL,
                    UsuarioNombre NVARCHAR(120) NULL,
                    TotalArticulosContados INT NOT NULL CONSTRAINT DF_TI_TotalArt DEFAULT 0,
                    TotalDiferenciasPositivas DECIMAL(18,4) NOT NULL CONSTRAINT DF_TI_DiffPos DEFAULT 0,
                    TotalDiferenciasNegativas DECIMAL(18,4) NOT NULL CONSTRAINT DF_TI_DiffNeg DEFAULT 0,
                    ImpactoFinancieroUSD DECIMAL(18,4) NOT NULL CONSTRAINT DF_TI_Impacto DEFAULT 0,
                    FechaInicio DATETIME NOT NULL CONSTRAINT DF_TI_FechaInicio DEFAULT GETDATE(),
                    FechaCierre DATETIME NULL
                );
            END

            IF OBJECT_ID('dbo.TomasInventarioDetalle', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.TomasInventarioDetalle (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    TomaId INT NOT NULL,
                    ArticuloId INT NOT NULL,
                    StockSistema DECIMAL(18,4) NOT NULL CONSTRAINT DF_TID_StockSis DEFAULT 0,
                    StockFisico DECIMAL(18,4) NOT NULL CONSTRAINT DF_TID_StockFis DEFAULT 0,
                    Diferencia DECIMAL(18,4) NOT NULL CONSTRAINT DF_TID_Diff DEFAULT 0,
                    CostoUnitarioUSD DECIMAL(18,4) NOT NULL CONSTRAINT DF_TID_Costo DEFAULT 0,
                    ImpactoUSD DECIMAL(18,4) NOT NULL CONSTRAINT DF_TID_Impacto DEFAULT 0,
                    UbicacionId INT NULL,
                    FechaConteo DATETIME NOT NULL CONSTRAINT DF_TID_Fecha DEFAULT GETDATE(),
                    CONSTRAINT FK_TID_Toma FOREIGN KEY (TomaId) REFERENCES dbo.TomasInventario(Id) ON DELETE CASCADE,
                    CONSTRAINT FK_TID_Articulo FOREIGN KEY (ArticuloId) REFERENCES dbo.Articulos(Id)
                );
                CREATE UNIQUE INDEX UX_TID_Toma_Articulo ON dbo.TomasInventarioDetalle(TomaId, ArticuloId);
            END

            -- Cola de Etiquetas Pendientes de Reemplazo (generadas desde Modo Admin en Inventario)
            IF OBJECT_ID('dbo.EtiquetasPendientes', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.EtiquetasPendientes (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    ArticuloId INT NOT NULL,
                    CantidadEtiquetas INT NOT NULL CONSTRAINT DF_EP_Cant DEFAULT 1,
                    Motivo NVARCHAR(250) NULL,
                    UsuarioNombre NVARCHAR(120) NULL,
                    Estado NVARCHAR(20) NOT NULL CONSTRAINT DF_EP_Estado DEFAULT 'PENDIENTE',
                    FechaRegistro DATETIME NOT NULL CONSTRAINT DF_EP_Fecha DEFAULT GETDATE(),
                    FechaImpresion DATETIME NULL,
                    CONSTRAINT FK_EP_Articulo FOREIGN KEY (ArticuloId) REFERENCES dbo.Articulos(Id) ON DELETE CASCADE
                );
            END
        `);

        console.log("✅ [SCHEMA] Esquema Cafetería (Recetas, Mermas, Producción, Ubicaciones, Suspendidas y Toma Inventario) verificado.");
    } catch (e: any) {
        console.error("⚠️ [SCHEMA] Error al verificar esquema:", e?.message);
    }
}
