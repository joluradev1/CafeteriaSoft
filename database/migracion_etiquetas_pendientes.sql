-- ============================================================================
-- MIGRACIÓN v1.3.0: Cola de Etiquetas Pendientes de Reemplazo
-- Compatible con VentasSoft y CafeteriaSoft (SQL Server)
-- ============================================================================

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
GO
