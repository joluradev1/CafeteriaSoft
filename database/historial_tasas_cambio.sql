-- Migration Script: Historial de Tasas de Cambio
IF OBJECT_ID('dbo.HistorialTasasCambio', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.HistorialTasasCambio (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Fecha DATETIME NOT NULL DEFAULT GETDATE(),
        Moneda VARCHAR(10) NOT NULL, -- 'VES', 'COP', 'BRL'
        Tasa DECIMAL(18, 6) NOT NULL,
        TasaAnterior DECIMAL(18, 6) NULL,
        UsuarioId INT NULL,
        Usuario NVARCHAR(100) NULL,
        Origen NVARCHAR(50) NOT NULL DEFAULT 'SISTEMA', -- 'CONFIGURACION', 'VENTAS', 'MANUAL', 'INICIAL'
        Notas NVARCHAR(255) NULL
    );

    CREATE INDEX IX_HistorialTasasCambio_Fecha ON dbo.HistorialTasasCambio (Fecha DESC);
    CREATE INDEX IX_HistorialTasasCambio_Moneda ON dbo.HistorialTasasCambio (Moneda, Fecha DESC);
END;

-- Sembrar con valores actuales de ConfiguracionSistema si la tabla está vacía
IF NOT EXISTS (SELECT 1 FROM dbo.HistorialTasasCambio)
BEGIN
    DECLARE @tasaVES DECIMAL(18, 6) = (SELECT TRY_CAST(Valor AS DECIMAL(18, 6)) FROM dbo.ConfiguracionSistema WHERE Clave = 'TASA_VES');
    DECLARE @tasaCOP DECIMAL(18, 6) = (SELECT TRY_CAST(Valor AS DECIMAL(18, 6)) FROM dbo.ConfiguracionSistema WHERE Clave = 'TASA_COP');
    DECLARE @tasaBRL DECIMAL(18, 6) = (SELECT TRY_CAST(Valor AS DECIMAL(18, 6)) FROM dbo.ConfiguracionSistema WHERE Clave = 'TASA_BRL');

    IF @tasaVES IS NOT NULL
        INSERT INTO dbo.HistorialTasasCambio (Fecha, Moneda, Tasa, Origen, Notas)
        VALUES (GETDATE(), 'VES', @tasaVES, 'INICIAL', 'Tasa inicial del sistema');

    IF @tasaCOP IS NOT NULL
        INSERT INTO dbo.HistorialTasasCambio (Fecha, Moneda, Tasa, Origen, Notas)
        VALUES (GETDATE(), 'COP', @tasaCOP, 'INICIAL', 'Tasa inicial del sistema');

    IF @tasaBRL IS NOT NULL
        INSERT INTO dbo.HistorialTasasCambio (Fecha, Moneda, Tasa, Origen, Notas)
        VALUES (GETDATE(), 'BRL', @tasaBRL, 'INICIAL', 'Tasa inicial del sistema');
END;
