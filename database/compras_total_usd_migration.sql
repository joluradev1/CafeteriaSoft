-- Migración: Soporte de TotalUSD, Moneda y TasaCambio en Compras
-- Permite que el Dashboard y reportes reflejen las compras con precisión multimoneda

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'TotalUSD')
    ALTER TABLE dbo.Compras ADD TotalUSD DECIMAL(18, 4) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'Moneda')
    ALTER TABLE dbo.Compras ADD Moneda VARCHAR(10) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'TasaCambio')
    ALTER TABLE dbo.Compras ADD TasaCambio DECIMAL(18, 4) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Compras') AND name = 'TasaBCV')
    ALTER TABLE dbo.Compras ADD TasaBCV DECIMAL(18, 4) NULL;
GO
