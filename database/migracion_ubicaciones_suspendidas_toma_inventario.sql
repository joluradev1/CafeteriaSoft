-- ============================================================================
-- MIGRACIÓN: Ubicaciones Físicas, Inhabilitación de Artículos,
--            Ventas Suspendidas / Cotizaciones y Toma de Inventario Rápido
-- Compatible con VentasSoft y CafeteriaSoft (SQL Server)
-- ============================================================================

-- 1. Tabla de Ubicaciones físicas (Estante 1, Vitrina 1, Nevera 1, Depósito, etc.)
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
GO

-- 2. Columnas de estado lógico y ubicación física en Articulos
IF COL_LENGTH('dbo.Articulos', 'Activo') IS NULL
    ALTER TABLE dbo.Articulos ADD Activo BIT NOT NULL CONSTRAINT DF_Articulos_Activo DEFAULT 1;

IF COL_LENGTH('dbo.Articulos', 'FechaInhabilitacion') IS NULL
    ALTER TABLE dbo.Articulos ADD FechaInhabilitacion DATETIME NULL;

IF COL_LENGTH('dbo.Articulos', 'MotivoInhabilitacion') IS NULL
    ALTER TABLE dbo.Articulos ADD MotivoInhabilitacion NVARCHAR(250) NULL;

IF COL_LENGTH('dbo.Articulos', 'UbicacionId') IS NULL
    ALTER TABLE dbo.Articulos ADD UbicacionId INT NULL;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE object_id = OBJECT_ID('dbo.FK_Articulos_Ubicacion'))
    ALTER TABLE dbo.Articulos ADD CONSTRAINT FK_Articulos_Ubicacion FOREIGN KEY (UbicacionId) REFERENCES dbo.Ubicaciones(Id);
GO

-- 3. Tabla de Ventas Suspendidas / Cotizaciones en Espera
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
GO

-- 4. Tablas de Toma de Inventario Rápido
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
GO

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
GO
