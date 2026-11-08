/* ====================================================================================
   SCRIPT DE MIGRACIÓN Y HOMOLOGACIÓN: DB_SJQVTA_V1 -> VERSIÓN ACTUAL (VENTASSOFT)
   Objetivo: Actualizar la estructura (tablas, columnas, restricciones, SPs y configuraciones)
             de DB_SJQVTA_V1 para compatibilidad total con la última versión de VentasSoft,
             preservando íntegramente todo el inventario, clientes, ventas y compras existentes.
   Base de datos destino: DB_SJQVTA_V1 (o la base que vayas a actualizar)
   ==================================================================================== */

USE [DB_SJQVTA_V1];
GO

PRINT '==================================================';
PRINT 'INICIANDO MIGRACIÓN DE DB_SJQVTA_V1 A VERSIÓN ACTUAL';
PRINT '==================================================';
GO

-- ====================================================================================
-- PASO 1: AGREGAR NUEVAS COLUMNAS A LAS TABLAS EXISTENTES
-- ====================================================================================
PRINT '>>> PASO 1: Agregando columnas faltantes a tablas maestras y transaccionales...';

-- 1.1 Tabla Articulos (Multimoneda y Utilidad)
IF COL_LENGTH('dbo.Articulos', 'UtilidadEsperada') IS NULL
BEGIN
    ALTER TABLE dbo.Articulos ADD UtilidadEsperada DECIMAL(18, 2) NOT NULL CONSTRAINT DF_Articulos_UtilidadEsperada DEFAULT (30);
    PRINT '  + Articulos.UtilidadEsperada agregado.';
END

IF COL_LENGTH('dbo.Articulos', 'CostoCompraUSD') IS NULL
BEGIN
    ALTER TABLE dbo.Articulos ADD CostoCompraUSD DECIMAL(18, 4) NULL;
    PRINT '  + Articulos.CostoCompraUSD agregado.';
END

IF COL_LENGTH('dbo.Articulos', 'CostoCompraCOP') IS NULL
BEGIN
    ALTER TABLE dbo.Articulos ADD CostoCompraCOP DECIMAL(18, 2) NULL;
    PRINT '  + Articulos.CostoCompraCOP agregado.';
END

IF COL_LENGTH('dbo.Articulos', 'CostoCompraVES') IS NULL
BEGIN
    ALTER TABLE dbo.Articulos ADD CostoCompraVES DECIMAL(18, 2) NULL;
    PRINT '  + Articulos.CostoCompraVES agregado.';
END

IF COL_LENGTH('dbo.Articulos', 'PrecioVentaUSD') IS NULL
BEGIN
    ALTER TABLE dbo.Articulos ADD PrecioVentaUSD DECIMAL(18, 4) NULL;
    PRINT '  + Articulos.PrecioVentaUSD agregado.';
END

IF COL_LENGTH('dbo.Articulos', 'PrecioVentaCOP') IS NULL
BEGIN
    ALTER TABLE dbo.Articulos ADD PrecioVentaCOP DECIMAL(18, 2) NULL;
    PRINT '  + Articulos.PrecioVentaCOP agregado.';
END

IF COL_LENGTH('dbo.Articulos', 'PrecioVentaVES') IS NULL
BEGIN
    ALTER TABLE dbo.Articulos ADD PrecioVentaVES DECIMAL(18, 2) NULL;
    PRINT '  + Articulos.PrecioVentaVES agregado.';
END

-- 1.2 Tabla Categorias (Porcentaje de Utilidad)
IF COL_LENGTH('dbo.Categorias', 'PorcentajeUtilidad') IS NULL
BEGIN
    ALTER TABLE dbo.Categorias ADD PorcentajeUtilidad DECIMAL(5, 2) NOT NULL CONSTRAINT DF_Categorias_PorcentajeUtilidad DEFAULT (30.00);
    PRINT '  + Categorias.PorcentajeUtilidad agregado.';
END

-- 1.3 Tabla Compras (Campos Multimoneda y Tasa)
IF COL_LENGTH('dbo.Compras', 'TotalUSD') IS NULL
BEGIN
    ALTER TABLE dbo.Compras ADD TotalUSD DECIMAL(18, 4) NULL;
    PRINT '  + Compras.TotalUSD agregado.';
END

IF COL_LENGTH('dbo.Compras', 'Moneda') IS NULL
BEGIN
    ALTER TABLE dbo.Compras ADD Moneda VARCHAR(10) NULL;
    PRINT '  + Compras.Moneda agregado.';
END

IF COL_LENGTH('dbo.Compras', 'TasaCambio') IS NULL
BEGIN
    ALTER TABLE dbo.Compras ADD TasaCambio DECIMAL(18, 4) NULL;
    PRINT '  + Compras.TasaCambio agregado.';
END

IF COL_LENGTH('dbo.Compras', 'TasaBCV') IS NULL
BEGIN
    ALTER TABLE dbo.Compras ADD TasaBCV DECIMAL(18, 4) NULL;
    PRINT '  + Compras.TasaBCV agregado.';
END

-- 1.4 Tabla Ventas (Multimoneda, Sesiones de Caja, Descuentos y Anulación)
IF COL_LENGTH('dbo.Ventas', 'TotalUSD') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD TotalUSD DECIMAL(18, 4) NULL;
    PRINT '  + Ventas.TotalUSD agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'TasaCOP') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD TasaCOP DECIMAL(18, 6) NULL;
    PRINT '  + Ventas.TasaCOP agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'TasaVES') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD TasaVES DECIMAL(18, 6) NULL;
    PRINT '  + Ventas.TasaVES agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'TasaBRL') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD TasaBRL DECIMAL(18, 6) NULL;
    PRINT '  + Ventas.TasaBRL agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'SesionCajaId') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD SesionCajaId INT NULL;
    PRINT '  + Ventas.SesionCajaId agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'DescuentoPorcentaje') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD DescuentoPorcentaje DECIMAL(5, 2) NOT NULL CONSTRAINT DF_Ventas_DescuentoPorcentaje DEFAULT (0);
    PRINT '  + Ventas.DescuentoPorcentaje agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'DescuentoUSD') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD DescuentoUSD DECIMAL(18, 2) NOT NULL CONSTRAINT DF_Ventas_DescuentoUSD DEFAULT (0);
    PRINT '  + Ventas.DescuentoUSD agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'AdminAutorizoId') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD AdminAutorizoId INT NULL;
    PRINT '  + Ventas.AdminAutorizoId agregado.';
END

IF COL_LENGTH('dbo.Ventas', 'FechaAnulacion') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD FechaAnulacion DATETIME NULL;
    PRINT '  + Ventas.FechaAnulacion agregado.';
END

-- 1.5 Tabla VentasDetalle (Ofertas y Promociones)
IF COL_LENGTH('dbo.VentasDetalle', 'OfertaId') IS NULL
BEGIN
    ALTER TABLE dbo.VentasDetalle ADD OfertaId INT NULL;
    PRINT '  + VentasDetalle.OfertaId agregado.';
END

IF COL_LENGTH('dbo.VentasDetalle', 'PrecioOriginal') IS NULL
BEGIN
    ALTER TABLE dbo.VentasDetalle ADD PrecioOriginal DECIMAL(18, 2) NULL;
    PRINT '  + VentasDetalle.PrecioOriginal agregado.';
END

IF COL_LENGTH('dbo.VentasDetalle', 'DescuentoOferta') IS NULL
BEGIN
    ALTER TABLE dbo.VentasDetalle ADD DescuentoOferta DECIMAL(18, 2) NULL;
    PRINT '  + VentasDetalle.DescuentoOferta agregado.';
END
GO

-- ====================================================================================
-- PASO 2: CREACIÓN DE LAS 11 TABLAS NUEVAS
-- ====================================================================================
PRINT '>>> PASO 2: Creando las tablas nuevas del sistema...';

-- 2.1 Roles
IF OBJECT_ID('dbo.Roles', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Roles (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Nombre NVARCHAR(50) NOT NULL UNIQUE,
        Activo BIT NOT NULL CONSTRAINT DF_Roles_Activo DEFAULT (1)
    );
    PRINT '  + Tabla dbo.Roles creada.';
END
GO

-- 2.2 Permisos
IF OBJECT_ID('dbo.Permisos', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Permisos (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Codigo NVARCHAR(64) NOT NULL UNIQUE,
        Descripcion NVARCHAR(200) NULL
    );
    PRINT '  + Tabla dbo.Permisos creada.';
END
GO

-- 2.3 RolesPermisos (Relación Rol - Permiso)
IF OBJECT_ID('dbo.RolesPermisos', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.RolesPermisos (
        RolId INT NOT NULL,
        PermisoId INT NOT NULL,
        CONSTRAINT PK_RolesPermisos PRIMARY KEY (RolId, PermisoId),
        CONSTRAINT FK_RolesPermisos_Roles FOREIGN KEY (RolId) REFERENCES dbo.Roles(Id),
        CONSTRAINT FK_RolesPermisos_Permisos FOREIGN KEY (PermisoId) REFERENCES dbo.Permisos(Id)
    );
    PRINT '  + Tabla dbo.RolesPermisos creada.';
END
GO

-- 2.4 Usuarios
IF OBJECT_ID('dbo.Usuarios', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Usuarios (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Usuario NVARCHAR(50) NOT NULL UNIQUE,
        PasswordHash NVARCHAR(255) NOT NULL,
        Activo BIT NOT NULL CONSTRAINT DF_Usuarios_Activo DEFAULT (1),
        FechaCreacion DATETIME NOT NULL CONSTRAINT DF_Usuarios_FechaCreacion DEFAULT (GETDATE())
    );
    PRINT '  + Tabla dbo.Usuarios creada.';
END
GO

-- 2.5 UsuariosRoles (Relación Usuario - Rol)
IF OBJECT_ID('dbo.UsuariosRoles', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.UsuariosRoles (
        UsuarioId INT NOT NULL,
        RolId INT NOT NULL,
        CONSTRAINT PK_UsuariosRoles PRIMARY KEY (UsuarioId, RolId),
        CONSTRAINT FK_UsuariosRoles_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios(Id),
        CONSTRAINT FK_UsuariosRoles_Roles FOREIGN KEY (RolId) REFERENCES dbo.Roles(Id)
    );
    PRINT '  + Tabla dbo.UsuariosRoles creada.';
END
GO

-- 2.6 SesionesCaja (Cuadre y Control de Turnos)
IF OBJECT_ID('dbo.SesionesCaja', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.SesionesCaja (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        UsuarioId INT NOT NULL,
        FechaApertura DATETIME NULL CONSTRAINT DF_SesionesCaja_FechaApertura DEFAULT (GETDATE()),
        MontoInicial DECIMAL(18, 2) NOT NULL,
        FechaCierre DATETIME NULL,
        MontoFinal DECIMAL(18, 2) NULL,
        Estado VARCHAR(20) NULL CONSTRAINT DF_SesionesCaja_Estado DEFAULT ('Abierta'),
        DetalleCierre NVARCHAR(MAX) NULL,
        CONSTRAINT FK_SesionesCaja_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios(Id)
    );
    PRINT '  + Tabla dbo.SesionesCaja creada.';
END
GO

-- 2.7 ConfiguracionSistema
IF OBJECT_ID('dbo.ConfiguracionSistema', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ConfiguracionSistema (
        Clave VARCHAR(50) NOT NULL PRIMARY KEY,
        Valor NVARCHAR(MAX) NOT NULL,
        Descripcion NVARCHAR(250) NULL,
        FechaActualizacion DATETIME NULL CONSTRAINT DF_ConfiguracionSistema_FechaActualizacion DEFAULT (GETDATE())
    );
    PRINT '  + Tabla dbo.ConfiguracionSistema creada.';
END
GO

-- 2.8 HistorialTasasCambio
IF OBJECT_ID('dbo.HistorialTasasCambio', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.HistorialTasasCambio (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Fecha DATETIME NOT NULL CONSTRAINT DF_HistorialTasasCambio_Fecha DEFAULT (GETDATE()),
        Moneda VARCHAR(10) NOT NULL,
        Tasa DECIMAL(18, 6) NOT NULL,
        TasaAnterior DECIMAL(18, 6) NULL,
        UsuarioId INT NULL,
        Usuario NVARCHAR(100) NULL,
        Origen NVARCHAR(50) NOT NULL CONSTRAINT DF_HistorialTasasCambio_Origen DEFAULT ('MANUAL'),
        Notas NVARCHAR(255) NULL
    );
    CREATE INDEX IX_HistorialTasasCambio_Fecha ON dbo.HistorialTasasCambio(Fecha);
    CREATE INDEX IX_HistorialTasasCambio_Moneda ON dbo.HistorialTasasCambio(Moneda);
    PRINT '  + Tabla dbo.HistorialTasasCambio creada.';
END
GO

-- 2.9 OfertasPromociones
IF OBJECT_ID('dbo.OfertasPromociones', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.OfertasPromociones (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Nombre NVARCHAR(150) NOT NULL,
        Tipo NVARCHAR(30) NOT NULL,
        CategoriaId INT NULL,
        ArticuloId INT NULL,
        PorcentajeDescuento DECIMAL(5, 2) NOT NULL,
        FechaInicio DATETIME NULL,
        FechaFin DATETIME NULL,
        Activo BIT NOT NULL CONSTRAINT DF_OfertasPromociones_Activo DEFAULT (1),
        FechaCreacion DATETIME NULL CONSTRAINT DF_OfertasPromociones_FechaCreacion DEFAULT (GETDATE()),
        CONSTRAINT FK_OfertasPromociones_Categorias FOREIGN KEY (CategoriaId) REFERENCES dbo.Categorias(Id),
        CONSTRAINT FK_OfertasPromociones_Articulos FOREIGN KEY (ArticuloId) REFERENCES dbo.Articulos(Id)
    );
    PRINT '  + Tabla dbo.OfertasPromociones creada.';
END
GO

-- 2.10 VentasPagos (Desglose de Formas de Pago y Vueltos)
IF OBJECT_ID('dbo.VentasPagos', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.VentasPagos (
        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        VentaId INT NOT NULL,
        FormaPago NVARCHAR(32) NOT NULL,
        Moneda CHAR(3) NOT NULL CONSTRAINT CK_VentasPagos_Moneda CHECK (Moneda IN ('USD', 'COP', 'VES', 'BRL')),
        Monto DECIMAL(18, 4) NOT NULL,
        MontoUSD DECIMAL(18, 6) NOT NULL,
        EsVuelto BIT NOT NULL CONSTRAINT DF_VentasPagos_EsVuelto DEFAULT (0),
        CONSTRAINT FK_VentasPagos_Ventas FOREIGN KEY (VentaId) REFERENCES dbo.Ventas(Id)
    );
    CREATE INDEX IX_VentasPagos_VentaId ON dbo.VentasPagos(VentaId);
    CREATE INDEX IX_VentasPagos_Forma_Moneda ON dbo.VentasPagos(FormaPago, Moneda, EsVuelto);
    PRINT '  + Tabla dbo.VentasPagos creada.';
END
GO

-- 2.11 AuditoriaAcciones
IF OBJECT_ID('dbo.AuditoriaAcciones', 'U') IS NULL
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
    CREATE INDEX IX_AuditoriaAcciones_Fecha ON dbo.AuditoriaAcciones(Fecha);
    CREATE INDEX IX_AuditoriaAcciones_Modulo ON dbo.AuditoriaAcciones(Modulo);
    CREATE INDEX IX_AuditoriaAcciones_UsuarioId ON dbo.AuditoriaAcciones(UsuarioId);
    PRINT '  + Tabla dbo.AuditoriaAcciones creada.';
END
GO

-- ====================================================================================
-- PASO 3: FOREIGN KEYS PENDIENTES SOBRE TABLAS EXISTENTES
-- ====================================================================================
PRINT '>>> PASO 3: Creando llaves foráneas en tablas maestras...';

-- Ventas -> SesionesCaja
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Ventas_SesionesCaja')
BEGIN
    ALTER TABLE dbo.Ventas ADD CONSTRAINT FK_Ventas_SesionesCaja 
        FOREIGN KEY (SesionCajaId) REFERENCES dbo.SesionesCaja(Id);
    PRINT '  + FK_Ventas_SesionesCaja creada.';
END

-- Ventas -> Usuarios (AdminAutorizoId)
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Ventas_Usuarios_AdminAutorizo')
BEGIN
    ALTER TABLE dbo.Ventas ADD CONSTRAINT FK_Ventas_Usuarios_AdminAutorizo 
        FOREIGN KEY (AdminAutorizoId) REFERENCES dbo.Usuarios(Id);
    PRINT '  + FK_Ventas_Usuarios_AdminAutorizo creada.';
END
GO

-- ====================================================================================
-- PASO 4: POBLACIÓN DE DATOS BASE Y CONFIGURACIÓN INICIAL DEL SISTEMA
-- ====================================================================================
PRINT '>>> PASO 4: Poblando permisos, roles y configuración base...';

-- 4.1 Permisos del Sistema
DECLARE @PermisosBase TABLE (Codigo NVARCHAR(64), Descripcion NVARCHAR(200));
INSERT INTO @PermisosBase(Codigo, Descripcion) VALUES
('DASHBOARD', 'Panel principal'),
('VENTAS', 'Cotizaciones/Ventas'),
('COMPRAS', 'Compras/Ingreso'),
('INVENTARIO', 'Inventario/Artículos'),
('PROVEEDORES', 'Proveedores'),
('RENTABILIDAD', 'Rentabilidad/Utilidad'),
('REPORTE_VENTAS_DIARIAS', 'Reporte de ventas'),
('REPORTE_CUADRE_CAJA', 'Cuadre de caja'),
('ADMIN_CONFIG', 'Configuración: usuarios y roles'),
('HISTORIAL_FACTURAS', 'Historial de facturas');

INSERT INTO dbo.Permisos(Codigo, Descripcion)
SELECT p.Codigo, p.Descripcion
FROM @PermisosBase p
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos x WHERE x.Codigo = p.Codigo);
PRINT '  + Permisos del sistema verificados y sincronizados.';

-- 4.2 Roles
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Nombre = 'ADMIN')
    INSERT INTO dbo.Roles(Nombre, Activo) VALUES ('ADMIN', 1);

IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Nombre = 'CAJERO')
    INSERT INTO dbo.Roles(Nombre, Activo) VALUES ('CAJERO', 1);

DECLARE @RolAdminId INT = (SELECT TOP 1 Id FROM dbo.Roles WHERE Nombre = 'ADMIN');
DECLARE @RolCajeroId INT = (SELECT TOP 1 Id FROM dbo.Roles WHERE Nombre = 'CAJERO');

-- ADMIN: Todos los permisos
INSERT INTO dbo.RolesPermisos(RolId, PermisoId)
SELECT @RolAdminId, p.Id
FROM dbo.Permisos p
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.RolesPermisos rp
    WHERE rp.RolId = @RolAdminId AND rp.PermisoId = p.Id
);

-- CAJERO: Solo módulo de Ventas (según configuración actual)
INSERT INTO dbo.RolesPermisos(RolId, PermisoId)
SELECT @RolCajeroId, p.Id
FROM dbo.Permisos p
WHERE p.Codigo = 'VENTAS'
  AND NOT EXISTS (
    SELECT 1 FROM dbo.RolesPermisos rp
    WHERE rp.RolId = @RolCajeroId AND rp.PermisoId = p.Id
);
PRINT '  + Roles y RolesPermisos configurados.';

-- 4.3 Usuario Administrador Inicial
-- Usuario por defecto: admin / admin123 (o tu contraseña habitual de admin)
-- Hash bcrypt para 'admin123': $2b$10$8K4vQMHWVwNf3fJva8Gmue6/hIX7Koh.Vz0BXrrESueA214LeT4Si
IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE Usuario = 'admin')
BEGIN
    INSERT INTO dbo.Usuarios (Usuario, PasswordHash, Activo, FechaCreacion)
    VALUES ('admin', '$2b$10$8K4vQMHWVwNf3fJva8Gmue6/hIX7Koh.Vz0BXrrESueA214LeT4Si', 1, GETDATE());

    DECLARE @NewAdminId INT = SCOPE_IDENTITY();
    INSERT INTO dbo.UsuariosRoles (UsuarioId, RolId) VALUES (@NewAdminId, @RolAdminId);
    PRINT '  + Usuario "admin" creado con rol ADMIN (clave inicial: admin123).';
END
GO

-- 4.4 Configuración del Sistema (Parámetros multimoneda, local y reportes)
MERGE dbo.ConfiguracionSistema AS target
USING (VALUES
    ('MONEDA_DEFECTO', 'USD', 'Moneda principal por defecto del sistema (USD, COP, VES)'),
    ('MONEDAS_ACTIVAS', 'USD,VES', 'Monedas activas en el sistema (USD, VES, COP, BRL)'),
    ('TASA_COP', '4000', 'Tasa de cambio Pesos Colombianos (COP) por 1 USD'),
    ('TASA_VES', '881.8769', 'Tasa de cambio Bolívares (VES) por 1 USD'),
    ('TASA_BRL', '5.5', 'Tasa de cambio Reales (BRL) por 1 USD'),
    ('AUTO_ACTUALIZAR_BCV', '1', 'Indica si el sistema actualiza automáticamente la tasa del BCV'),
    ('NOMBRE_TIENDA', 'SAN JUAN', 'Nombre comercial de la tienda o negocio'),
    ('DIRECCION_TIENDA', 'SAN JUAN DE COLON', 'Dirección fiscal o del local'),
    ('SLOGAN_TIENDA', 'Punto de Venta', 'Slogan o subtítulo del negocio'),
    ('FORMATO_IMPRESION', '58mm', 'Formato de impresion de tickets (80mm o 58mm)'),
    ('MENSAJE_TICKET', '¡Gracias por su compra!', 'Mensaje de agradecimiento al pie del ticket'),
    ('NOTIFICACIONES_CIERRE_ACTIVO', '0', 'Activa o desactiva el envío automático de reportes al cerrar caja')
) AS source (Clave, Valor, Descripcion)
ON target.Clave = source.Clave
WHEN NOT MATCHED THEN
    INSERT (Clave, Valor, Descripcion, FechaActualizacion)
    VALUES (source.Clave, source.Valor, source.Descripcion, GETDATE());
PRINT '  + ConfiguracionSistema inicializada correctamente.';
GO

-- ====================================================================================
-- PASO 5: MIGRACIÓN / HOMOLOGACIÓN DE VALORES EN INVENTARIO (SIN PERDER PRECIOS)
-- ====================================================================================
PRINT '>>> PASO 5: Inicializando campos multimoneda en Articulos respetando tus precios...';

-- Se inicializa UtilidadEsperada en 30 si está nula
UPDATE dbo.Articulos
SET UtilidadEsperada = 30
WHERE UtilidadEsperada IS NULL OR UtilidadEsperada = 0;

-- Si CostoCompraUSD / PrecioVentaUSD son NULL, se inicializan con el valor base actual
UPDATE dbo.Articulos
SET 
    CostoCompraUSD = ISNULL(CostoCompraUSD, ISNULL(CostoCompra, 0)),
    PrecioVentaUSD = ISNULL(PrecioVentaUSD, ISNULL(PrecioVenta, 0)),
    CostoCompraCOP = ISNULL(CostoCompraCOP, 0),
    PrecioVentaCOP = ISNULL(PrecioVentaCOP, 0),
    CostoCompraVES = ISNULL(CostoCompraVES, 0),
    PrecioVentaVES = ISNULL(PrecioVentaVES, 0)
WHERE CostoCompraUSD IS NULL OR PrecioVentaUSD IS NULL;

-- Sincronizar las columnas base PrecioVenta y CostoCompra con USD (evita que queden montos en pesos en las columnas base)
UPDATE dbo.Articulos
SET 
    PrecioVenta = PrecioVentaUSD,
    CostoCompra = CostoCompraUSD
WHERE PrecioVentaUSD IS NOT NULL 
  AND CostoCompraUSD IS NOT NULL
  AND PrecioVentaUSD > 0;

PRINT '  + Articulos actualizados con campos multimoneda y base USD.';
GO

-- ====================================================================================
-- PASO 6: ACTUALIZACIÓN DE PROCEDIMIENTOS ALMACENADOS (STORED PROCEDURES)
-- ====================================================================================
PRINT '>>> PASO 6: Actualizando los 2 Stored Procedures con la lógica actual...';
GO

-- 6.1 Procedimiento dbo.sp_Reporte_Inventario_Alertas
CREATE OR ALTER PROCEDURE [dbo].[sp_Reporte_Inventario_Alertas]
    @AlmacenId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT 
        A.Id AS ArticuloId,
        A.Codigo,
        A.Nombre AS Producto,
        AL.Nombre AS Almacen,
        S.Existencia,
        CASE 
            WHEN S.Existencia <= 2 THEN 'CRITICO'
            WHEN S.Existencia <= 5 THEN 'BAJO'
            ELSE 'NORMAL'
        END AS Estado,
        (S.Existencia * A.CostoCompra) AS ValorInventario,
        A.PrecioVenta,
        A.PrecioVentaUSD,
        A.PrecioVentaVES,
        A.PrecioVentaCOP,
        A.CostoCompra,
        A.CostoCompraUSD,
        A.UtilidadEsperada,
        A.CategoriaId,
        C.Nombre AS CategoriaNombre,
        CAST(ISNULL(C.PorcentajeUtilidad, 30.00) AS FLOAT) AS CategoriaUtilidad
    FROM Stock S
    INNER JOIN Articulos A ON S.ArticuloId = A.Id
    INNER JOIN Almacenes AL ON S.AlmacenId = AL.Id
    LEFT JOIN Categorias C ON A.CategoriaId = C.Id
    WHERE (@AlmacenId IS NULL OR S.AlmacenId = @AlmacenId)
    ORDER BY S.Existencia ASC; 
END;
GO
PRINT '  + sp_Reporte_Inventario_Alertas actualizado.';
GO

-- 6.2 Procedimiento dbo.sp_Venta_Registrar (Soporta SesionCajaId)
CREATE OR ALTER PROCEDURE [dbo].[sp_Venta_Registrar]
    @ClienteId INT,
    @NumeroFactura NVARCHAR(50),
    @ArticuloId INT,
    @Cantidad DECIMAL(20,4),
    @PrecioVenta DECIMAL(20,4),
    @AlmacenId INT,
    @NombreNuevo NVARCHAR(150) = NULL,
    @CedulaNueva NVARCHAR(50) = NULL,
    @TelefonoNuevo NVARCHAR(50) = NULL,
    @DireccionNueva NVARCHAR(250) = NULL,
    @SesionCajaId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    
    DECLARE @VentaId INT;
    DECLARE @CostoActual DECIMAL(20,4);
    
    -- Obtener costo actual del artículo
    SELECT @CostoActual = CostoCompra FROM Articulos WHERE Id = @ArticuloId;

    BEGIN TRY
        BEGIN TRANSACTION;

            -- 0. LÓGICA DE AUTO-CREACIÓN DE CLIENTE
            IF (@ClienteId = 1 AND @CedulaNueva IS NOT NULL AND @CedulaNueva <> '')
            BEGIN
                DECLARE @ExisteId INT;
                SELECT @ExisteId = Id FROM Clientes WHERE Cedula_Rif = @CedulaNueva;

                IF @ExisteId IS NOT NULL
                BEGIN
                    SET @ClienteId = @ExisteId;
                END
                ELSE
                BEGIN
                    INSERT INTO Clientes (Nombre, Cedula_Rif, Telefono, Direccion)
                    VALUES (@NombreNuevo, @CedulaNueva, @TelefonoNuevo, @DireccionNueva);
                    
                    SET @ClienteId = SCOPE_IDENTITY();
                END
            END

            -- 1. Intentar obtener el ID de la venta si la cabecera ya existe
            SELECT @VentaId = Id FROM Ventas WHERE NumeroFactura = @NumeroFactura;

            -- 2. Si no existe, crear la cabecera con el ClienteId final y la SesionCajaId
            IF @VentaId IS NULL
            BEGIN
                INSERT INTO Ventas (ClienteId, NumeroFactura, Fecha, SubTotal, Impuesto, Total, SesionCajaId)
                VALUES (@ClienteId, @NumeroFactura, GETDATE(), (@Cantidad * @PrecioVenta), 0, (@Cantidad * @PrecioVenta), @SesionCajaId);
                
                SET @VentaId = SCOPE_IDENTITY();
            END
            ELSE
            BEGIN
                -- Si ya existe (segundo artículo de la misma factura), actualizar totales
                UPDATE Ventas 
                SET SubTotal = SubTotal + (@Cantidad * @PrecioVenta),
                    Total = Total + (@Cantidad * @PrecioVenta)
                WHERE Id = @VentaId;
            END

            -- 3. Registrar Detalle
            INSERT INTO VentasDetalle (VentaId, ArticuloId, Cantidad, PrecioUnitario, CostoHistorico)
            VALUES (@VentaId, @ArticuloId, @Cantidad, @PrecioVenta, @CostoActual);

            -- 4. Verificación de Stock
            IF (SELECT ISNULL(Existencia, 0) FROM Stock WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId) < @Cantidad
            BEGIN
                RAISERROR('Stock insuficiente para el artículo seleccionado.', 16, 1);
            END

            -- 5. Descontar Stock
            UPDATE Stock 
            SET Existencia = Existencia - @Cantidad 
            WHERE ArticuloId = @ArticuloId AND AlmacenId = @AlmacenId;

            IF @@ROWCOUNT = 0
            BEGIN
                RAISERROR('Error: No se encontró registro de stock para este artículo en el almacén %d.', 16, 1, @AlmacenId);
            END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
PRINT '  + sp_Venta_Registrar actualizado.';
GO

PRINT '==================================================';
PRINT 'MIGRACIÓN Y HOMOLOGACIÓN COMPLETADA EXITOSAMENTE';
PRINT '==================================================';
GO
