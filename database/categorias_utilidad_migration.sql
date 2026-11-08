-- ==============================================================================
-- VentasSoft - Migración: Categorías y Porcentajes de Utilidad para Artículos
-- ==============================================================================

USE [DB_SJQVTA];
GO

-- 1. Agregar PorcentajeUtilidad a la tabla Categorias si no existe
IF NOT EXISTS (
    SELECT 1 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_NAME = 'Categorias' AND COLUMN_NAME = 'PorcentajeUtilidad'
)
BEGIN
    ALTER TABLE Categorias 
    ADD PorcentajeUtilidad DECIMAL(5,2) CONSTRAINT DF_Categorias_PorcentajeUtilidad DEFAULT 30.00 NOT NULL;
    PRINT 'Columna PorcentajeUtilidad agregada a Categorias.';
END
ELSE
BEGIN
    PRINT 'Columna PorcentajeUtilidad ya existe en Categorias.';
END
GO

-- 2. Insertar categorías predeterminadas si la tabla está vacía
IF NOT EXISTS (SELECT 1 FROM Categorias)
BEGIN
    INSERT INTO Categorias (Codigo, Nombre, Activo, PorcentajeUtilidad) VALUES 
    ('GEN', 'GENERAL', 1, 30.00),
    ('VIV', 'VÍVERES', 1, 25.00),
    ('BEB', 'BEBIDAS Y REFRESCOS', 1, 30.00),
    ('LAC', 'LÁCTEOS Y REFRIGERADOS', 1, 25.00),
    ('ASE', 'ASEO Y LIMPIEZA', 1, 30.00),
    ('GOL', 'GOLOSINAS Y SNACKS', 1, 35.00),
    ('FAR', 'FARMACIA Y CUIDADO PERSONAL', 1, 20.00);
    PRINT 'Categorías iniciales creadas.';
END
GO

-- 3. Asignar categoría por defecto a artículos huérfanos
DECLARE @DefaultCategoriaId INT = (SELECT TOP 1 Id FROM Categorias ORDER BY Id ASC);
IF @DefaultCategoriaId IS NOT NULL
BEGIN
    UPDATE Articulos 
    SET CategoriaId = @DefaultCategoriaId 
    WHERE CategoriaId IS NULL OR CategoriaId = 0;
    PRINT 'Artículos huérfanos asignados a categoría inicial.';
END
GO

PRINT 'Migración de Categorías y Utilidad completada exitosamente.';
GO
