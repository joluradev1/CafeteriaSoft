-- ============================================================================
-- SCRIPT DE PRODUCCIÓN: Crear / Actualizar Rol y Usuario MASTER
-- Usuario: MASTER
-- Clave:   ja23082008* (hash bcrypt 10 rounds)
-- 100% Idempotente: seguro para ejecutar en cualquier BD de VentasSoft / CafeteriaSoft
-- ============================================================================

SET NOCOUNT ON;

-- 0. Asegurar columna NombreCompleto en Usuarios (por si es una BD antigua)
IF COL_LENGTH('dbo.Usuarios', 'NombreCompleto') IS NULL
BEGIN
    ALTER TABLE dbo.Usuarios ADD NombreCompleto NVARCHAR(150) NULL;
END
GO

DECLARE @MasterRoleId INT;
DECLARE @AdminRoleId  INT;
DECLARE @MasterUserId INT;
DECLARE @PasswordHash NVARCHAR(255) = N'$2b$10$yyGA1qrlYe.IuZcF5xGYtOIweRY3imuMH.az4nQjJVZqtbhyRrXc.';

-- 1. Crear o recuperar el rol MASTER
SELECT TOP 1 @MasterRoleId = Id FROM dbo.Roles WHERE UPPER(Nombre) = 'MASTER';
IF @MasterRoleId IS NULL
BEGIN
    INSERT INTO dbo.Roles (Nombre) VALUES ('MASTER');
    SET @MasterRoleId = SCOPE_IDENTITY();
END

-- 2. Asignar TODOS los permisos existentes al rol MASTER
INSERT INTO dbo.RolesPermisos (RolId, PermisoId)
SELECT @MasterRoleId, p.Id
FROM dbo.Permisos p
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.RolesPermisos rp
    WHERE rp.RolId = @MasterRoleId AND rp.PermisoId = p.Id
);

-- 3. Crear o actualizar el usuario MASTER
SELECT TOP 1 @MasterUserId = Id FROM dbo.Usuarios WHERE UPPER(Usuario) = 'MASTER';
IF @MasterUserId IS NULL
BEGIN
    INSERT INTO dbo.Usuarios (Usuario, NombreCompleto, PasswordHash, Activo)
    VALUES ('MASTER', 'SUPER USUARIO MASTER', @PasswordHash, 1);
    SET @MasterUserId = SCOPE_IDENTITY();
END
ELSE
BEGIN
    UPDATE dbo.Usuarios
    SET NombreCompleto = 'SUPER USUARIO MASTER',
        PasswordHash   = @PasswordHash,
        Activo         = 1
    WHERE Id = @MasterUserId;
END

-- 4. Vincular usuario MASTER con rol MASTER
IF NOT EXISTS (SELECT 1 FROM dbo.UsuariosRoles WHERE UsuarioId = @MasterUserId AND RolId = @MasterRoleId)
BEGIN
    INSERT INTO dbo.UsuariosRoles (UsuarioId, RolId) VALUES (@MasterUserId, @MasterRoleId);
END

-- 5. Vincular también con rol ADMIN (si existe en la BD)
SELECT TOP 1 @AdminRoleId = Id FROM dbo.Roles WHERE UPPER(Nombre) = 'ADMIN';
IF @AdminRoleId IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.UsuariosRoles WHERE UsuarioId = @MasterUserId AND RolId = @AdminRoleId)
BEGIN
    INSERT INTO dbo.UsuariosRoles (UsuarioId, RolId) VALUES (@MasterUserId, @AdminRoleId);
END

-- Verificación final
SELECT
    u.Id,
    u.Usuario,
    u.NombreCompleto,
    u.Activo,
    r.Nombre AS RolAsignado
FROM dbo.Usuarios u
INNER JOIN dbo.UsuariosRoles ur ON ur.UsuarioId = u.Id
INNER JOIN dbo.Roles r ON r.Id = ur.RolId
WHERE u.Id = @MasterUserId;
GO
