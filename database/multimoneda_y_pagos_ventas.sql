/*
  VentasSoft — Multimoneda (USD base) y formas de pago / vueltos para cuadre de caja.
  Ejecutar una vez en SQL Server sobre la base DB_SJQVTA (o la que uses).

  Tasas guardadas en Ventas: unidades de moneda local por 1 USD
  (ej. TasaCOP = 4000 significa 1 USD = 4000 COP).
*/

IF COL_LENGTH('dbo.Ventas', 'TotalUSD') IS NULL
    ALTER TABLE dbo.Ventas ADD TotalUSD DECIMAL(18, 4) NULL;

IF COL_LENGTH('dbo.Ventas', 'TasaCOP') IS NULL
    ALTER TABLE dbo.Ventas ADD TasaCOP DECIMAL(18, 6) NULL;

IF COL_LENGTH('dbo.Ventas', 'TasaVES') IS NULL
    ALTER TABLE dbo.Ventas ADD TasaVES DECIMAL(18, 6) NULL;

IF COL_LENGTH('dbo.Ventas', 'TasaBRL') IS NULL
    ALTER TABLE dbo.Ventas ADD TasaBRL DECIMAL(18, 6) NULL;

IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    INNER JOIN sys.schemas s ON t.schema_id = s.schema_id
    WHERE t.name = 'VentasPagos' AND s.name = 'dbo'
)
BEGIN
    CREATE TABLE dbo.VentasPagos (
        Id            INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
        VentaId       INT NOT NULL,
        FormaPago     NVARCHAR(32) NOT NULL,
        Moneda        CHAR(3) NOT NULL
            CONSTRAINT CK_VentasPagos_Moneda CHECK (Moneda IN ('USD', 'COP', 'VES', 'BRL')),
        Monto         DECIMAL(18, 4) NOT NULL,
        MontoUSD      DECIMAL(18, 6) NOT NULL,
        EsVuelto      BIT NOT NULL CONSTRAINT DF_VentasPagos_EsVuelto DEFAULT (0),
        CONSTRAINT FK_VentasPagos_Ventas FOREIGN KEY (VentaId) REFERENCES dbo.Ventas (Id)
    );
    CREATE INDEX IX_VentasPagos_VentaId ON dbo.VentasPagos (VentaId);
    CREATE INDEX IX_VentasPagos_Forma_Moneda ON dbo.VentasPagos (FormaPago, Moneda, EsVuelto);
END
GO
