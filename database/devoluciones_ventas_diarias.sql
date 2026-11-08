/*
  VentasSoft — Registro de FechaAnulacion para soporte de Devoluciones en Ventas Diarias
  Ejecutar en SQL Server sobre la base DB_SJQVTA
*/

IF COL_LENGTH('dbo.Ventas', 'FechaAnulacion') IS NULL
BEGIN
    ALTER TABLE dbo.Ventas ADD FechaAnulacion DATETIME NULL;
END
GO

-- Sincronizar fechas para ventas previamente anuladas
UPDATE dbo.Ventas 
SET FechaAnulacion = Fecha 
WHERE (Estado = 0 OR NumeroFactura LIKE 'ANULADA-%') AND FechaAnulacion IS NULL;
GO
