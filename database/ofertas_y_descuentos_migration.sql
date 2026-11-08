-- Migración para soporte de Ofertas/Promociones y Descuentos autorizados en Ventas

-- 1. Tabla OfertasPromociones
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'OfertasPromociones')
BEGIN
    CREATE TABLE OfertasPromociones (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Nombre NVARCHAR(150) NOT NULL,
        Tipo NVARCHAR(30) NOT NULL, -- 'CATEGORIA' | 'ARTICULO'
        CategoriaId INT NULL FOREIGN KEY REFERENCES Categorias(Id),
        ArticuloId INT NULL FOREIGN KEY REFERENCES Articulos(Id),
        PorcentajeDescuento DECIMAL(5,2) NOT NULL,
        FechaInicio DATETIME NULL,
        FechaFin DATETIME NULL,
        Activo BIT NOT NULL DEFAULT 1,
        FechaCreacion DATETIME DEFAULT GETDATE()
    );
    PRINT 'Tabla OfertasPromociones creada exitosamente.';
END
ELSE
BEGIN
    PRINT 'La tabla OfertasPromociones ya existe.';
END
GO

-- 2. Columnas en Ventas para Descuento en Caja
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Ventas' AND COLUMN_NAME = 'DescuentoPorcentaje')
BEGIN
    ALTER TABLE Ventas ADD DescuentoPorcentaje DECIMAL(5,2) CONSTRAINT DF_Ventas_DescuentoPorcentaje DEFAULT 0 NOT NULL;
    PRINT 'Columna DescuentoPorcentaje añadida a Ventas.';
END
GO

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Ventas' AND COLUMN_NAME = 'DescuentoUSD')
BEGIN
    ALTER TABLE Ventas ADD DescuentoUSD DECIMAL(18,2) CONSTRAINT DF_Ventas_DescuentoUSD DEFAULT 0 NOT NULL;
    PRINT 'Columna DescuentoUSD añadida a Ventas.';
END
GO

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Ventas' AND COLUMN_NAME = 'AdminAutorizoId')
BEGIN
    ALTER TABLE Ventas ADD AdminAutorizoId INT NULL FOREIGN KEY REFERENCES Usuarios(Id);
    PRINT 'Columna AdminAutorizoId añadida a Ventas.';
END
GO

-- 3. Columnas en VentasDetalle para desglose de Oferta por Artículo
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'VentasDetalle' AND COLUMN_NAME = 'OfertaId')
BEGIN
    ALTER TABLE VentasDetalle ADD OfertaId INT NULL;
    PRINT 'Columna OfertaId añadida a VentasDetalle.';
END
GO

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'VentasDetalle' AND COLUMN_NAME = 'PrecioOriginal')
BEGIN
    ALTER TABLE VentasDetalle ADD PrecioOriginal DECIMAL(18,2) NULL;
    PRINT 'Columna PrecioOriginal añadida a VentasDetalle.';
END
GO

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'VentasDetalle' AND COLUMN_NAME = 'DescuentoOferta')
BEGIN
    ALTER TABLE VentasDetalle ADD DescuentoOferta DECIMAL(18,2) NULL;
    PRINT 'Columna DescuentoOferta añadida a VentasDetalle.';
END
GO
