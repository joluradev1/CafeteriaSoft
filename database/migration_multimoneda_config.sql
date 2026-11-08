-- Migration Script: Multi-moneda Configurable y Campos de Precios/Costos en Artículos

-- 1. Crear tabla ConfiguracionSistema si no existe
IF OBJECT_ID('dbo.ConfiguracionSistema', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ConfiguracionSistema (
        Clave VARCHAR(50) PRIMARY KEY,
        Valor NVARCHAR(MAX) NOT NULL,
        Descripcion NVARCHAR(250) NULL,
        FechaActualizacion DATETIME DEFAULT GETDATE()
    );
END
GO

-- 2. Insertar valores por defecto para Monedas y Tasas si no existen
IF NOT EXISTS (SELECT 1 FROM dbo.ConfiguracionSistema WHERE Clave = 'MONEDA_DEFECTO')
    INSERT INTO dbo.ConfiguracionSistema (Clave, Valor, Descripcion) VALUES ('MONEDA_DEFECTO', 'USD', 'Moneda principal por defecto del sistema (USD, COP, VES)');

IF NOT EXISTS (SELECT 1 FROM dbo.ConfiguracionSistema WHERE Clave = 'TASA_COP')
    INSERT INTO dbo.ConfiguracionSistema (Clave, Valor, Descripcion) VALUES ('TASA_COP', '4000', 'Tasa de cambio Pesos Colombianos (COP) por 1 USD');

IF NOT EXISTS (SELECT 1 FROM dbo.ConfiguracionSistema WHERE Clave = 'TASA_VES')
    INSERT INTO dbo.ConfiguracionSistema (Clave, Valor, Descripcion) VALUES ('TASA_VES', '40', 'Tasa de cambio Bolívares (VES) por 1 USD');

IF NOT EXISTS (SELECT 1 FROM dbo.ConfiguracionSistema WHERE Clave = 'TASA_BRL')
    INSERT INTO dbo.ConfiguracionSistema (Clave, Valor, Descripcion) VALUES ('TASA_BRL', '5.5', 'Tasa de cambio Reales (BRL) por 1 USD');
GO

-- 3. Agregar columnas a la tabla Articulos si no existen
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Articulos') AND name = 'CostoCompraUSD')
    ALTER TABLE dbo.Articulos ADD CostoCompraUSD DECIMAL(18, 4) NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Articulos') AND name = 'CostoCompraCOP')
    ALTER TABLE dbo.Articulos ADD CostoCompraCOP DECIMAL(18, 2) NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Articulos') AND name = 'CostoCompraVES')
    ALTER TABLE dbo.Articulos ADD CostoCompraVES DECIMAL(18, 2) NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Articulos') AND name = 'PrecioVentaUSD')
    ALTER TABLE dbo.Articulos ADD PrecioVentaUSD DECIMAL(18, 4) NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Articulos') AND name = 'PrecioVentaCOP')
    ALTER TABLE dbo.Articulos ADD PrecioVentaCOP DECIMAL(18, 2) NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Articulos') AND name = 'PrecioVentaVES')
    ALTER TABLE dbo.Articulos ADD PrecioVentaVES DECIMAL(18, 2) NULL;
GO

-- 4. Popular artículos existentes si tienen nulos los nuevos campos
UPDATE dbo.Articulos
SET 
    CostoCompraUSD = ISNULL(CostoCompraUSD, ISNULL(CostoCompra, 0)/ 3175),
    CostoCompraCOP = ISNULL(CostoCompraCOP, ISNULL(CostoCompra, 0)),
    CostoCompraVES = ISNULL(CostoCompraVES, ISNULL(CostoCompra, 0) * 0.277),
    PrecioVentaUSD = ISNULL(PrecioVentaUSD, ISNULL(PrecioVenta, 0)/ 3175),
    PrecioVentaCOP = ISNULL(PrecioVentaCOP, ISNULL(PrecioVenta, 0)),
    PrecioVentaVES = ISNULL(PrecioVentaVES, ISNULL(PrecioVenta, 0) * 0.277)
WHERE CostoCompraUSD IS NULL OR PrecioVentaUSD IS NULL OR PrecioVentaCOP IS NULL;
GO
