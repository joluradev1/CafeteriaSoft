/*
  VentasSoft — Bitácora de acciones por usuario.
  Ejecutar en SQL Server sobre la base del sistema.
*/

IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    WHERE t.name = 'AuditoriaAcciones' AND t.schema_id = SCHEMA_ID('dbo')
)
BEGIN
    CREATE TABLE dbo.AuditoriaAcciones (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        UsuarioId INT NULL,
        Usuario NVARCHAR(50) NULL,
        Modulo NVARCHAR(60) NOT NULL,
        Accion NVARCHAR(120) NOT NULL,
        Metodo NVARCHAR(10) NULL,
        Ruta NVARCHAR(300) NULL,
        Entidad NVARCHAR(60) NULL,
        EntidadId NVARCHAR(100) NULL,
        Estado NVARCHAR(20) NOT NULL,
        HttpStatus INT NULL,
        ErrorMensaje NVARCHAR(1000) NULL,
        PayloadJson NVARCHAR(MAX) NULL,
        Fecha DATETIME NOT NULL CONSTRAINT DF_AuditoriaAcciones_Fecha DEFAULT (GETDATE())
    );

    CREATE INDEX IX_AuditoriaAcciones_Fecha ON dbo.AuditoriaAcciones(Fecha DESC);
    CREATE INDEX IX_AuditoriaAcciones_UsuarioId ON dbo.AuditoriaAcciones(UsuarioId, Fecha DESC);
    CREATE INDEX IX_AuditoriaAcciones_Modulo ON dbo.AuditoriaAcciones(Modulo, Fecha DESC);
END
GO

