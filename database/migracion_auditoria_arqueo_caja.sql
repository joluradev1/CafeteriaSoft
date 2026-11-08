/*
  =============================================================================
  VentasSoft — Migración: Auditoría, Observaciones y Arqueo de Caja del Supervisor
  =============================================================================
  Descripción:
    Permite al supervisor realizar la auditoría física del cierre de turno,
    registrar observaciones (faltantes, sobrantes, pagos cruzados, billetes deteriorados),
    almacenar el monto real físico recibido y el estado de la auditoría.
  
  Compatibilidad:
    SQL Server 2012 / 2014 / 2016 / 2019 / 2022 / Express.
    Script idempotente (puede ejecutarse múltiples veces de forma segura).
  =============================================================================
*/

USE [DB_SJQVTA]; -- Ajustar al nombre de la base de datos si es diferente en otro entorno
GO

-- 1. Observaciones del supervisor (notas detalladas del cuadre/cierre)
IF COL_LENGTH('dbo.SesionesCaja', 'ObservacionesSupervisor') IS NULL
BEGIN
    ALTER TABLE dbo.SesionesCaja ADD ObservacionesSupervisor NVARCHAR(MAX) NULL;
    PRINT 'Columna ObservacionesSupervisor agregada a SesionesCaja.';
END
ELSE
BEGIN
    PRINT 'Columna ObservacionesSupervisor ya existe.';
END
GO

-- 2. Estado formal de la auditoría del turno (PENDIENTE, CONFORME, CON_FALTANTE, CON_SOBRANTE, PAGOS_CRUZADOS, EN_REVISION)
IF COL_LENGTH('dbo.SesionesCaja', 'EstadoAuditoria') IS NULL
BEGIN
    ALTER TABLE dbo.SesionesCaja ADD EstadoAuditoria VARCHAR(30) DEFAULT 'PENDIENTE' NOT NULL;
    PRINT 'Columna EstadoAuditoria agregada a SesionesCaja.';
END
ELSE
BEGIN
    PRINT 'Columna EstadoAuditoria ya existe.';
END
GO

-- 3. Usuario del supervisor o administrador que realizó la auditoría física
IF COL_LENGTH('dbo.SesionesCaja', 'AuditadoPorUsuarioId') IS NULL
BEGIN
    ALTER TABLE dbo.SesionesCaja ADD AuditadoPorUsuarioId INT NULL;
    PRINT 'Columna AuditadoPorUsuarioId agregada a SesionesCaja.';
END
ELSE
BEGIN
    PRINT 'Columna AuditadoPorUsuarioId ya existe.';
END
GO

-- 4. Fecha y hora en la que se realizó la auditoría física
IF COL_LENGTH('dbo.SesionesCaja', 'FechaAuditoria') IS NULL
BEGIN
    ALTER TABLE dbo.SesionesCaja ADD FechaAuditoria DATETIME NULL;
    PRINT 'Columna FechaAuditoria agregada a SesionesCaja.';
END
ELSE
BEGIN
    PRINT 'Columna FechaAuditoria ya existe.';
END
GO

-- 5. Monto físico real entregado y recibido por el supervisor en moneda base (USD)
IF COL_LENGTH('dbo.SesionesCaja', 'MontoRecibidoFisico') IS NULL
BEGIN
    ALTER TABLE dbo.SesionesCaja ADD MontoRecibidoFisico DECIMAL(18,2) NULL;
    PRINT 'Columna MontoRecibidoFisico agregada a SesionesCaja.';
END
ELSE
BEGIN
    PRINT 'Columna MontoRecibidoFisico ya existe.';
END
GO

-- 6. Desglose detallado de la auditoría (JSON con ajustes, pagos cruzados o verificación por método de pago)
IF COL_LENGTH('dbo.SesionesCaja', 'DetalleAuditoria') IS NULL
BEGIN
    ALTER TABLE dbo.SesionesCaja ADD DetalleAuditoria NVARCHAR(MAX) NULL;
    PRINT 'Columna DetalleAuditoria agregada a SesionesCaja.';
END
ELSE
BEGIN
    PRINT 'Columna DetalleAuditoria ya existe.';
END
GO

-- 7. Clave foránea para AuditadoPorUsuarioId hacia Usuarios(Id) si no existe
IF NOT EXISTS (
    SELECT * FROM sys.foreign_keys 
    WHERE object_id = OBJECT_ID('dbo.FK_SesionesCaja_AuditadoPor')
)
BEGIN
    ALTER TABLE dbo.SesionesCaja 
    ADD CONSTRAINT FK_SesionesCaja_AuditadoPor 
    FOREIGN KEY (AuditadoPorUsuarioId) REFERENCES dbo.Usuarios(Id);
    PRINT 'Restricción FK_SesionesCaja_AuditadoPor creada exitosamente.';
END
ELSE
BEGIN
    PRINT 'Restricción FK_SesionesCaja_AuditadoPor ya existe.';
END
GO

PRINT '=============================================================';
PRINT 'Migración de Auditoría y Arqueo de Caja finalizada con éxito.';
PRINT '=============================================================';
GO
