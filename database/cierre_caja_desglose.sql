/*
  VentasSoft — Soporte para desglose de formas de pago en cierre de caja.
  Agrega la columna DetalleCierre a la tabla SesionesCaja para almacenar
  el reporte detallado declarado por el cajero (JSON con montos por forma de pago).
*/

IF COL_LENGTH('dbo.SesionesCaja', 'DetalleCierre') IS NULL
BEGIN
    ALTER TABLE dbo.SesionesCaja ADD DetalleCierre NVARCHAR(MAX) NULL;
    PRINT 'Columna DetalleCierre agregada a SesionesCaja exitosamente.';
END
ELSE
BEGIN
    PRINT 'La columna DetalleCierre ya existe en SesionesCaja.';
END
GO
