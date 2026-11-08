-- ==============================================================================
-- VentasSoft - Migración: Restringir perfil CAJERO únicamente a Cotizaciones
-- ==============================================================================

USE [DB_SJQVTA];
GO

-- 1. Crear permiso específico para el módulo de Historial de Facturas
IF NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE Codigo = 'HISTORIAL_FACTURAS')
BEGIN
    INSERT INTO dbo.Permisos (Codigo, Descripcion)
    VALUES ('HISTORIAL_FACTURAS', 'Historial de facturas');
    PRINT 'Permiso HISTORIAL_FACTURAS creado.';
END
GO

-- 2. Asignar HISTORIAL_FACTURAS al rol ADMIN
DECLARE @AdminId INT = (SELECT TOP 1 Id FROM dbo.Roles WHERE Nombre = 'ADMIN');
DECLARE @HistorialPermisoId INT = (SELECT TOP 1 Id FROM dbo.Permisos WHERE Codigo = 'HISTORIAL_FACTURAS');

IF @AdminId IS NOT NULL AND @HistorialPermisoId IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.RolesPermisos WHERE RolId = @AdminId AND PermisoId = @HistorialPermisoId)
    BEGIN
        INSERT INTO dbo.RolesPermisos (RolId, PermisoId) VALUES (@AdminId, @HistorialPermisoId);
        PRINT 'Permiso HISTORIAL_FACTURAS asignado a ADMIN.';
    END
END
GO

-- 3. Dejar al rol CAJERO única y exclusivamente con el permiso de Cotizaciones / Ventas ('VENTAS')
DECLARE @CajeroId INT = (SELECT TOP 1 Id FROM dbo.Roles WHERE Nombre = 'CAJERO');
DECLARE @VentasPermisoId INT = (SELECT TOP 1 Id FROM dbo.Permisos WHERE Codigo = 'VENTAS');

IF @CajeroId IS NOT NULL AND @VentasPermisoId IS NOT NULL
BEGIN
    -- Eliminar todos los demás permisos asignados al rol CAJERO
    DELETE FROM dbo.RolesPermisos 
    WHERE RolId = @CajeroId AND PermisoId <> @VentasPermisoId;

    -- Garantizar que tenga VENTAS
    IF NOT EXISTS (SELECT 1 FROM dbo.RolesPermisos WHERE RolId = @CajeroId AND PermisoId = @VentasPermisoId)
    BEGIN
        INSERT INTO dbo.RolesPermisos (RolId, PermisoId) VALUES (@CajeroId, @VentasPermisoId);
    END

    PRINT 'Permisos de CAJERO restringidos exclusivamente a Cotizaciones (VENTAS).';
END
GO

PRINT 'Migración de perfil Cajero completada exitosamente.';
GO
