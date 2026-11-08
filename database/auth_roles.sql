/*
  VentasSoft — Auth por usuario/clave + RBAC (roles/permisos)
  Ejecutar en SQL Server sobre la BD principal (DB_SJQVTA o la que uses).

  Permisos (Codigo):
    DASHBOARD
    VENTAS
    COMPRAS
    INVENTARIO
    PROVEEDORES
    RENTABILIDAD
    REPORTE_VENTAS_DIARIAS
    REPORTE_CUADRE_CAJA
    ADMIN_CONFIG
*/

IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = 'dbo') THROW 50000, 'Schema dbo no existe', 1;

-- Roles
IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    WHERE t.name = 'Roles' AND t.schema_id = SCHEMA_ID('dbo')
)
BEGIN
    CREATE TABLE dbo.Roles (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Nombre NVARCHAR(50) NOT NULL UNIQUE,
        Activo BIT NOT NULL CONSTRAINT DF_Roles_Activo DEFAULT (1)
    );
END
GO

-- Usuarios
IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    WHERE t.name = 'Usuarios' AND t.schema_id = SCHEMA_ID('dbo')
)
BEGIN
    CREATE TABLE dbo.Usuarios (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Usuario NVARCHAR(50) NOT NULL UNIQUE,
        PasswordHash NVARCHAR(255) NOT NULL,
        Activo BIT NOT NULL CONSTRAINT DF_Usuarios_Activo DEFAULT (1),
        FechaCreacion DATETIME NOT NULL CONSTRAINT DF_Usuarios_FechaCreacion DEFAULT (GETDATE())
    );
END
GO

-- Permisos
IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    WHERE t.name = 'Permisos' AND t.schema_id = SCHEMA_ID('dbo')
)
BEGIN
    CREATE TABLE dbo.Permisos (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Codigo NVARCHAR(64) NOT NULL UNIQUE,
        Descripcion NVARCHAR(200) NULL
    );
END
GO

-- Join Usuario-Rol (multi-rol soportado)
IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    WHERE t.name = 'UsuariosRoles' AND t.schema_id = SCHEMA_ID('dbo')
)
BEGIN
    CREATE TABLE dbo.UsuariosRoles (
        UsuarioId INT NOT NULL,
        RolId INT NOT NULL,
        CONSTRAINT PK_UsuariosRoles PRIMARY KEY (UsuarioId, RolId),
        CONSTRAINT FK_UsuariosRoles_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios(Id),
        CONSTRAINT FK_UsuariosRoles_Roles FOREIGN KEY (RolId) REFERENCES dbo.Roles(Id)
    );
END
GO

-- Join Rol-Permiso
IF NOT EXISTS (
    SELECT 1 FROM sys.tables t
    WHERE t.name = 'RolesPermisos' AND t.schema_id = SCHEMA_ID('dbo')
)
BEGIN
    CREATE TABLE dbo.RolesPermisos (
        RolId INT NOT NULL,
        PermisoId INT NOT NULL,
        CONSTRAINT PK_RolesPermisos PRIMARY KEY (RolId, PermisoId),
        CONSTRAINT FK_RolesPermisos_Roles FOREIGN KEY (RolId) REFERENCES dbo.Roles(Id),
        CONSTRAINT FK_RolesPermisos_Permisos FOREIGN KEY (PermisoId) REFERENCES dbo.Permisos(Id)
    );
END
GO

-- Seed permisos
DECLARE @Permisos TABLE (Codigo NVARCHAR(64), Descripcion NVARCHAR(200));
INSERT INTO @Permisos(Codigo, Descripcion) VALUES
('DASHBOARD', 'Panel principal'),
('VENTAS', 'Cotizaciones/Ventas'),
('COMPRAS', 'Compras/Ingreso'),
('INVENTARIO', 'Inventario/Artículos'),
('PROVEEDORES', 'Proveedores'),
('RENTABILIDAD', 'Rentabilidad/Utilidad'),
('REPORTE_VENTAS_DIARIAS', 'Reporte de ventas'),
('REPORTE_CUADRE_CAJA', 'Cuadre de caja'),
('ADMIN_CONFIG', 'Configuración: usuarios y roles');

INSERT INTO dbo.Permisos(Codigo, Descripcion)
SELECT p.Codigo, p.Descripcion
FROM @Permisos p
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos x WHERE x.Codigo = p.Codigo);

-- Seed roles
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Nombre = 'ADMIN')
    INSERT INTO dbo.Roles(Nombre) VALUES ('ADMIN');

IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Nombre = 'CAJERO')
    INSERT INTO dbo.Roles(Nombre) VALUES ('CAJERO');

-- Seed RolePermisos
DECLARE @AdminId INT = (SELECT TOP 1 Id FROM dbo.Roles WHERE Nombre = 'ADMIN');
DECLARE @CajeroId INT = (SELECT TOP 1 Id FROM dbo.Roles WHERE Nombre = 'CAJERO');

-- ADMIN: todo
INSERT INTO dbo.RolesPermisos(RolId, PermisoId)
SELECT @AdminId, p.Id
FROM dbo.Permisos p
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.RolesPermisos rp
    WHERE rp.RolId = @AdminId AND rp.PermisoId = p.Id
);

-- CAJERO: ventas + cuadre + reporte ventas diarias
INSERT INTO dbo.RolesPermisos(RolId, PermisoId)
SELECT @CajeroId, p.Id
FROM dbo.Permisos p
WHERE p.Codigo IN ('VENTAS','REPORTE_CUADRE_CAJA','REPORTE_VENTAS_DIARIAS')
  AND NOT EXISTS (
    SELECT 1 FROM dbo.RolesPermisos rp
    WHERE rp.RolId = @CajeroId AND rp.PermisoId = p.Id
);

GO

