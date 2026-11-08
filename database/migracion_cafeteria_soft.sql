-- ==========================================================================================
-- SCRIPT DE MIGRACIÓN: CAFETERIA SOFT (Cafeterías, Heladerías, Pastelerías y Confiterías)
-- Agrega soporte de Tipos de Artículo, Unidades de Medida, Recetas (Escandallos),
-- Órdenes de Producción Interna (Horneado/Elaboración) y Control de Mermas Tipificadas.
-- ==========================================================================================

SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF COL_LENGTH('dbo.Articulos', 'TipoArticulo') IS NULL
        ALTER TABLE dbo.Articulos ADD TipoArticulo VARCHAR(20) NOT NULL CONSTRAINT DF_Articulos_TipoArticulo DEFAULT 'REVENTA';

    IF COL_LENGTH('dbo.Articulos', 'UnidadMedida') IS NULL
        ALTER TABLE dbo.Articulos ADD UnidadMedida VARCHAR(20) NOT NULL CONSTRAINT DF_Articulos_UnidadMedida DEFAULT 'und';

    IF COL_LENGTH('dbo.Articulos', 'RendimientoLote') IS NULL
        ALTER TABLE dbo.Articulos ADD RendimientoLote DECIMAL(18,4) NOT NULL CONSTRAINT DF_Articulos_RendimientoLote DEFAULT 1;

    IF COL_LENGTH('dbo.Articulos', 'StockMinimo') IS NULL
        ALTER TABLE dbo.Articulos ADD StockMinimo DECIMAL(18,4) NOT NULL CONSTRAINT DF_Articulos_StockMinimo DEFAULT 0;

    -- Permitir cantidades decimales en Stock para gramos, mililitros, litros, etc.
    ALTER TABLE dbo.Stock ALTER COLUMN Existencia DECIMAL(18,4) NOT NULL;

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

    COMMIT TRANSACTION;
    PRINT 'Migración Cafeteria Soft completada con éxito.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
